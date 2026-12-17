import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma } from "@prisma/client";
import { prisma } from "./db.js";

// A backup is every table as plain JSON, for moving all data to another
// instance (export here, import there). Ids are kept, so every link between
// students, groups, assignments and grades survives the move.

export const BACKUP_FORMAT = "elevdokumentation-backup";
export const BACKUP_VERSION = 1;

type FieldType = "string" | "nullableString" | "int" | "boolean" | "date";

// Every column of every table, in insert order (parents before children).
// Import reads exactly these fields; anything else in the file is ignored.
const TABLES = {
  courses: { name: "string", sortOrder: "int", page: "int", nationalTestDelprov: "string", showNationalTest: "boolean" },
  groupCourses: { group: "string", course: "string" },
  assignments: { id: "string", course: "string", name: "string", sortOrder: "int", createdAt: "date" },
  students: {
    id: "string",
    firstName: "string",
    lastName: "string",
    group: "string",
    archived: "boolean",
    createdAt: "date",
    updatedAt: "date",
  },
  teachingGroups: { id: "string", name: "string", course: "nullableString", createdAt: "date" },
  teachingGroupMembers: { groupId: "string", studentId: "string" },
  assignmentGrades: { id: "string", studentId: "string", assignmentId: "string", grade: "string" },
  nationalTestGrades: { id: "string", studentId: "string", course: "string", delprov: "string", grade: "string" },
  courseNotes: { id: "string", studentId: "string", course: "string", notes: "string", summaryGrade: "string" },
  appSettings: { key: "string", value: "string" },
} satisfies Record<string, Record<string, FieldType>>;

type TableName = keyof typeof TABLES;
type Row = Record<string, string | number | boolean | Date | null>;
export type BackupData = Record<TableName, Row[]>;
export type BackupCounts = Record<TableName, number>;

const TABLE_NAMES = Object.keys(TABLES) as TableName[];

export class BackupError extends Error {}

export async function exportBackup() {
  const [
    courses,
    groupCourses,
    assignments,
    students,
    teachingGroups,
    teachingGroupMembers,
    assignmentGrades,
    nationalTestGrades,
    courseNotes,
    appSettings,
  ] = await Promise.all([
    prisma.course.findMany(),
    prisma.groupCourse.findMany(),
    prisma.assignment.findMany(),
    prisma.student.findMany(),
    prisma.teachingGroup.findMany(),
    prisma.teachingGroupMember.findMany(),
    prisma.assignmentGrade.findMany(),
    prisma.nationalTestGrade.findMany(),
    prisma.courseNote.findMany(),
    prisma.appSetting.findMany(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      courses,
      groupCourses,
      assignments,
      students,
      teachingGroups,
      teachingGroupMembers,
      assignmentGrades,
      nationalTestGrades,
      courseNotes,
      appSettings,
    },
  };
}

export async function currentCounts(): Promise<BackupCounts> {
  const counts = await Promise.all([
    prisma.course.count(),
    prisma.groupCourse.count(),
    prisma.assignment.count(),
    prisma.student.count(),
    prisma.teachingGroup.count(),
    prisma.teachingGroupMember.count(),
    prisma.assignmentGrade.count(),
    prisma.nationalTestGrade.count(),
    prisma.courseNote.count(),
    prisma.appSetting.count(),
  ]);
  return Object.fromEntries(TABLE_NAMES.map((t, i) => [t, counts[i]])) as BackupCounts;
}

function parseField(value: unknown, type: FieldType): Row[string] | undefined {
  switch (type) {
    case "string":
      return typeof value === "string" ? value : undefined;
    case "nullableString":
      return value === null || typeof value === "string" ? value : undefined;
    case "int":
      return Number.isInteger(value) ? (value as number) : undefined;
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "date": {
      if (typeof value !== "string") return undefined;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? undefined : date;
    }
  }
}

// Checks the whole file before anything is touched, so a broken or foreign
// file is rejected with a clear message instead of half-replacing the data.
export function parseBackup(body: unknown): BackupData {
  const file = body as { format?: unknown; version?: unknown; data?: unknown } | null;
  if (!file || typeof file !== "object" || file.format !== BACKUP_FORMAT) {
    throw new BackupError("Filen är ingen säkerhetskopia från Elevdokumentation");
  }
  if (typeof file.version !== "number" || file.version > BACKUP_VERSION) {
    throw new BackupError("Säkerhetskopian kommer från en nyare version av appen. Uppdatera den här instansen först.");
  }
  const data = file.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") throw new BackupError("Säkerhetskopian saknar data");

  const result = {} as BackupData;
  for (const table of TABLE_NAMES) {
    const rows = data[table] ?? [];
    if (!Array.isArray(rows)) throw new BackupError(`Säkerhetskopian är skadad (${table})`);
    const fields = Object.entries(TABLES[table]) as [string, FieldType][];
    result[table] = rows.map((raw, i) => {
      const row: Row = {};
      for (const [field, type] of fields) {
        const value = parseField((raw as Record<string, unknown> | null)?.[field], type);
        if (value === undefined) throw new BackupError(`Säkerhetskopian är skadad (${table}, rad ${i + 1}: ${field})`);
        row[field] = value;
      }
      return row;
    });
  }
  return result;
}

// Prisma resolves a relative SQLite path against the prisma/ folder, which
// is ../prisma from both src/ and dist/.
function databaseDir(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:")) return null;
  const file = url.slice("file:".length).split("?")[0];
  const prismaDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../prisma");
  return path.dirname(path.resolve(prismaDir, file));
}

const SNAPSHOTS_KEPT = 10;

// Saves the current data next to the database before an import replaces it,
// so an import into the wrong instance can be undone by importing this file.
async function saveSnapshot(): Promise<string | null> {
  const dir = databaseDir();
  if (!dir) return null;
  const backupDir = path.join(dir, "backups");
  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(backupDir, `fore-import-${stamp}.json`);
  await fs.writeFile(file, JSON.stringify(await exportBackup()), { mode: 0o600 });

  const old = (await fs.readdir(backupDir))
    .filter((f) => f.startsWith("fore-import-") && f.endsWith(".json"))
    .sort()
    .slice(0, -SNAPSHOTS_KEPT);
  await Promise.all(old.map((f) => fs.rm(path.join(backupDir, f))));
  return file;
}

// Replaces all data with the backup's, in one transaction: either every row
// is imported or nothing changes.
export async function importBackup(data: BackupData): Promise<{ counts: BackupCounts; snapshot: string | null }> {
  const snapshot = await saveSnapshot();
  try {
    await prisma.$transaction(
      async (tx) => {
        // Children first; the remaining tables cascade from these anyway.
        await tx.teachingGroupMember.deleteMany();
        await tx.assignmentGrade.deleteMany();
        await tx.nationalTestGrade.deleteMany();
        await tx.courseNote.deleteMany();
        await tx.teachingGroup.deleteMany();
        await tx.student.deleteMany();
        await tx.assignment.deleteMany();
        await tx.groupCourse.deleteMany();
        await tx.course.deleteMany();
        await tx.appSetting.deleteMany();

        type Data<T> = T extends { createMany(args: { data: infer D }): unknown } ? D : never;
        await tx.course.createMany({ data: data.courses as Data<typeof tx.course> });
        await tx.groupCourse.createMany({ data: data.groupCourses as Data<typeof tx.groupCourse> });
        await tx.assignment.createMany({ data: data.assignments as Data<typeof tx.assignment> });
        await tx.student.createMany({ data: data.students as Data<typeof tx.student> });
        await tx.teachingGroup.createMany({ data: data.teachingGroups as Data<typeof tx.teachingGroup> });
        await tx.teachingGroupMember.createMany({
          data: data.teachingGroupMembers as Data<typeof tx.teachingGroupMember>,
        });
        await tx.assignmentGrade.createMany({ data: data.assignmentGrades as Data<typeof tx.assignmentGrade> });
        await tx.nationalTestGrade.createMany({ data: data.nationalTestGrades as Data<typeof tx.nationalTestGrade> });
        await tx.courseNote.createMany({ data: data.courseNotes as Data<typeof tx.courseNote> });
        await tx.appSetting.createMany({ data: data.appSettings as Data<typeof tx.appSetting> });
      },
      { timeout: 60_000 },
    );
  } catch (err) {
    // Duplicate ids or links to rows that aren't in the file.
    if (err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003"].includes(err.code)) {
      throw new BackupError("Säkerhetskopian är skadad: den innehåller dubbletter eller trasiga kopplingar");
    }
    throw err;
  }
  return { counts: await currentCounts(), snapshot };
}
