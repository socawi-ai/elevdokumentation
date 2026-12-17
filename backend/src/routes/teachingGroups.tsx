import { Router } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { renderToStream } from "@react-pdf/renderer";
import { prisma } from "../db.js";
import { asyncHandler } from "../asyncHandler.js";
import { getGroupCourseMap, groupTakesCourse, listCourses } from "../courses.js";
import { getStudentDataBundles } from "../studentData.js";
import { GroupOverviewPdfDocument } from "../pdf/GroupOverviewPdfDocument.js";
import { ASSIGNMENT_ORDER } from "./assignments.js";

export const teachingGroupsRouter = Router();

const MAX_MEMBER_IDS = 500;
const DUPLICATE_ERROR = "En grupp med det namnet finns redan";

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function isNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}

function parseIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MEMBER_IDS) return null;
  return [...new Set(value.filter((id): id is string => typeof id === "string"))];
}

// undefined = not given, null = no course, string = an existing course name;
// "invalid" for anything else (including a course that doesn't exist).
async function parseCourse(value: unknown): Promise<string | null | undefined | "invalid"> {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  return (await prisma.course.findUnique({ where: { name: value } })) ? value : "invalid";
}

// The name column's unique index is case-sensitive, but "Ma1 grupp A" and
// "ma1 grupp a" would look like the same group in the UI, so names are
// compared case-insensitively here (same reasoning as student duplicates).
async function nameTaken(name: string, excludeId?: string): Promise<boolean> {
  const groups = await prisma.teachingGroup.findMany({ select: { id: true, name: true } });
  const key = name.toLowerCase();
  return groups.some((g) => g.id !== excludeId && g.name.toLowerCase() === key);
}

// Every group with how many active students it has. Membership itself comes
// with each student (Student.teachingGroupIds), not from here.
teachingGroupsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const groups = await prisma.teachingGroup.findMany({
      include: { _count: { select: { members: { where: { student: { archived: false } } } } } },
    });
    const collator = new Intl.Collator("sv");
    res.json(
      groups
        .map((g) => ({ id: g.id, name: g.name, course: g.course, memberCount: g._count.members }))
        .sort((a, b) => collator.compare(a.name, b.name)),
    );
  }),
);

teachingGroupsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { name } = req.body;
    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({ error: "Gruppens namn krävs" });
      return;
    }
    const course = await parseCourse(req.body.course);
    if (course === "invalid" || !course) {
      res.status(400).json({ error: "Välj vilken kurs gruppen läser" });
      return;
    }
    if (await nameTaken(name.trim())) {
      res.status(409).json({ error: DUPLICATE_ERROR });
      return;
    }
    try {
      const group = await prisma.teachingGroup.create({ data: { name: name.trim(), course } });
      res.status(201).json({ id: group.id, name: group.name, course: group.course, memberCount: 0 });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      res.status(409).json({ error: DUPLICATE_ERROR });
    }
  }),
);

teachingGroupsRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const { name } = req.body;
    const data: Prisma.TeachingGroupUncheckedUpdateInput = {};
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({ error: "Gruppens namn krävs" });
        return;
      }
      if (await nameTaken(name.trim(), req.params.id)) {
        res.status(409).json({ error: DUPLICATE_ERROR });
        return;
      }
      data.name = name.trim();
    }
    const course = await parseCourse(req.body.course);
    if (course === "invalid" || course === null) {
      res.status(400).json({ error: "Välj vilken kurs gruppen läser" });
      return;
    }
    if (course !== undefined) data.course = course;
    try {
      const group = await prisma.teachingGroup.update({ where: { id: req.params.id }, data });
      res.json({ id: group.id, name: group.name, course: group.course });
    } catch (err) {
      if (isUniqueViolation(err)) res.status(409).json({ error: DUPLICATE_ERROR });
      else if (isNotFound(err)) res.status(404).json({ error: "Gruppen hittades inte" });
      else throw err;
    }
  }),
);

// Deleting a group only removes the grouping — students and their grades stay.
teachingGroupsRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    try {
      await prisma.teachingGroup.delete({ where: { id: req.params.id } });
      res.status(204).end();
    } catch (err) {
      if (!isNotFound(err)) throw err;
      res.status(404).json({ error: "Gruppen hittades inte" });
    }
  }),
);

// The group's grade sheet for its course: every active member as a row, the
// course's assignments as columns (see GroupOverviewPdfDocument). A group
// with no course (made before groups had one) gets a page per course its
// members' klasser take instead.
teachingGroupsRouter.get(
  "/:id/pdf",
  asyncHandler(async (req, res) => {
    const group = await prisma.teachingGroup.findUnique({
      where: { id: req.params.id },
      include: { members: { where: { student: { archived: false } }, include: { student: true } } },
    });
    if (!group) {
      res.status(404).json({ error: "Gruppen hittades inte" });
      return;
    }
    const collator = new Intl.Collator("sv");
    const students = group.members
      .map((m) => m.student)
      .sort((a, b) => collator.compare(a.lastName, b.lastName) || collator.compare(a.firstName, b.firstName));
    const [allCourses, assignments, groupCourseMap, dataByStudentId] = await Promise.all([
      listCourses(),
      prisma.assignment.findMany({ orderBy: ASSIGNMENT_ORDER }),
      getGroupCourseMap(),
      getStudentDataBundles(students.map((s) => s.id)),
    ]);
    const courses = group.course ? allCourses.filter((c) => c.name === group.course) : allCourses;
    const stream = await renderToStream(
      <GroupOverviewPdfDocument
        groupName={group.name}
        students={students}
        courses={courses}
        assignments={assignments}
        // Being put in a course's group is an explicit choice, so it wins
        // over the klass → courses configuration.
        studentTakesCourse={(student, course) =>
          course === group.course || groupTakesCourse(groupCourseMap, student.group, course)
        }
        dataByStudentId={dataByStudentId}
      />,
    );
    const safeName = group.name.replace(/[^\w-]+/g, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="grupp-${safeName}.pdf"`);
    stream.pipe(res);
  }),
);

// Adds students to the group; ones already in it are left alone.
teachingGroupsRouter.post(
  "/:id/members",
  asyncHandler(async (req, res) => {
    const ids = parseIds(req.body?.ids);
    if (!ids) {
      res.status(400).json({ error: "Inga elever valda" });
      return;
    }
    const group = await prisma.teachingGroup.findUnique({
      where: { id: req.params.id },
      include: { members: { select: { studentId: true } } },
    });
    if (!group) {
      res.status(404).json({ error: "Gruppen hittades inte" });
      return;
    }
    const existing = new Set(group.members.map((m) => m.studentId));
    const students = await prisma.student.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const toAdd = students.map((s) => s.id).filter((id) => !existing.has(id));
    // createMany's skipDuplicates isn't supported on SQLite, hence the filter above.
    if (toAdd.length > 0) {
      await prisma.teachingGroupMember.createMany({
        data: toAdd.map((studentId) => ({ groupId: group.id, studentId })),
      });
    }
    res.json({ added: toAdd.length, alreadyMembers: students.length - toAdd.length });
  }),
);

teachingGroupsRouter.post(
  "/:id/remove-members",
  asyncHandler(async (req, res) => {
    const ids = parseIds(req.body?.ids);
    if (!ids) {
      res.status(400).json({ error: "Inga elever valda" });
      return;
    }
    const result = await prisma.teachingGroupMember.deleteMany({
      where: { groupId: req.params.id, studentId: { in: ids } },
    });
    res.json({ removed: result.count });
  }),
);
