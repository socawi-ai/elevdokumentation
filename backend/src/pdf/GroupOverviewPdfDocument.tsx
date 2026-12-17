import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { Student, Assignment } from "../generated/prisma/client.js";
import type { CourseConfig } from "../courses.js";
import type { StudentDataBundle } from "../studentData.js";

// A grupp's grade sheet: one landscape page (or more, if the group is long)
// per course, students as rows and the course's assignments as columns.
// Grades already entered are printed; empty cells are left blank to grade
// by hand.

const PAGE_MARGIN = 42.5; // 15mm
const PAGE_WIDTH = 841.89; // A4 landscape
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

const NAME_COLUMN_WIDTH = 140;
const KLASS_COLUMN_WIDTH = 42;
const MAX_GRADE_COLUMN_WIDTH = 60;
// Past this many grade columns they'd get too narrow to write in, so the
// course's table is split into several, each repeating the name column.
const MAX_GRADE_COLUMNS_PER_TABLE = 18;

const ROW_HEIGHT = 20;
const HEADER_HEIGHT = 44;

const ACCENT_COLOR = "#2F5D3A";

const styles = StyleSheet.create({
  page: {
    padding: PAGE_MARGIN,
    paddingBottom: PAGE_MARGIN + 10,
    fontFamily: "Helvetica",
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    color: ACCENT_COLOR,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 10,
    color: "#444",
    marginBottom: 6,
  },
  titleRule: {
    height: 2,
    backgroundColor: ACCENT_COLOR,
    marginBottom: 10,
  },
  courseHeading: {
    fontSize: 14,
    fontWeight: 700,
    color: ACCENT_COLOR,
    marginBottom: 6,
  },
  // The outer border lives on the header row and name cells, not here: a
  // bordered table View would draw a stub of left border below its last row
  // wherever it breaks across pages.
  table: {
    // Shrink to the columns' width instead of stretching across the page.
    alignSelf: "flex-start",
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    height: ROW_HEIGHT,
  },
  rowShaded: {
    backgroundColor: "#f1f4f1",
  },
  headerRow: {
    flexDirection: "row",
    height: HEADER_HEIGHT,
    backgroundColor: "#e7f0e9",
    borderTopWidth: 1,
    borderColor: "#000",
  },
  cell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#000",
    justifyContent: "center",
    overflow: "hidden",
  },
  nameCell: {
    borderLeftWidth: 1,
    width: NAME_COLUMN_WIDTH,
    paddingLeft: 4,
    paddingRight: 4,
  },
  klassCell: {
    width: KLASS_COLUMN_WIDTH,
    paddingLeft: 3,
  },
  gradeCell: {
    alignItems: "center",
  },
  // The separating border before the nationella prov columns.
  firstNationalTestCell: {
    borderLeftWidth: 1.5,
  },
  summaryCell: {
    borderLeftWidth: 1.5,
  },
  headerText: {
    fontSize: 7,
    fontWeight: 700,
    textAlign: "center",
    paddingLeft: 2,
    paddingRight: 2,
  },
  headerTextLeft: {
    fontSize: 8,
    fontWeight: 700,
  },
  nameText: {
    fontSize: 9,
  },
  klassText: {
    fontSize: 8,
    color: "#444",
  },
  // Kept at 8pt like the student PDF's grade boxes: react-pdf silently drops
  // larger text in short boxes (see StudentPdfDocument's gradeBoxText).
  gradeText: {
    fontSize: 8,
    fontWeight: 700,
  },
  note: {
    fontSize: 9,
    color: "#666",
    marginBottom: 8,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: PAGE_MARGIN,
    right: PAGE_MARGIN,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 4,
    borderTopWidth: 0.5,
    borderTopColor: "#ccc",
  },
  footerText: {
    fontSize: 8,
    color: "#888",
  },
});

// Same abbreviations as the student PDF and the grade grid, so the two
// non-letter options fit a narrow cell.
const GRADE_LABELS: Record<string, string> = { "Inte närvarande": "Frv", Deltagit: "Delt" };

type Column =
  | { kind: "assignment"; label: string; assignmentId: string }
  | { kind: "delprov"; label: string; delprov: string; first: boolean }
  | { kind: "summary"; label: string };

type OverviewStudent = Pick<Student, "id" | "firstName" | "lastName" | "group">;

function courseColumns(course: CourseConfig, assignments: Pick<Assignment, "id" | "course" | "name">[]): Column[] {
  const columns: Column[] = assignments
    .filter((a) => a.course === course.name)
    .map((a) => ({ kind: "assignment", label: a.name, assignmentId: a.id }));
  if (course.showNationalTest && course.nationalTestDelprov.length > 0) {
    course.nationalTestDelprov.forEach((d, i) =>
      columns.push({ kind: "delprov", label: `NP ${d}`, delprov: d, first: i === 0 }),
    );
    columns.push({ kind: "summary", label: "Sammanf. betyg" });
  }
  return columns;
}

function cellGrade(data: StudentDataBundle | undefined, course: string, col: Column): string {
  if (!data) return "";
  if (col.kind === "assignment") return data.assignmentGrades[col.assignmentId] ?? "";
  if (col.kind === "delprov") return data.nationalTestGrades[course]?.[col.delprov] ?? "";
  return data.courseNotes[course]?.summaryGrade ?? "";
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

function columnStyle(col: Column) {
  if (col.kind === "delprov" && col.first) return styles.firstNationalTestCell;
  if (col.kind === "summary") return styles.summaryCell;
  return {};
}

function GradeTable({
  course,
  columns,
  students,
  dataByStudentId,
  showKlass,
}: {
  course: string;
  columns: Column[];
  students: OverviewStudent[];
  dataByStudentId: Map<string, StudentDataBundle>;
  showKlass: boolean;
}) {
  const fixedWidth = NAME_COLUMN_WIDTH + (showKlass ? KLASS_COLUMN_WIDTH : 0);
  // -1: the name cell's left border.
  const gradeWidth = Math.min(MAX_GRADE_COLUMN_WIDTH, (CONTENT_WIDTH - fixedWidth - 1) / columns.length);

  return (
    <View style={styles.table}>
      {/* fixed: repeats the header on every page this table spills onto. */}
      <View style={styles.headerRow} fixed>
        <View style={[styles.cell, styles.nameCell]}>
          <Text style={styles.headerTextLeft}>Elev</Text>
        </View>
        {showKlass && (
          <View style={[styles.cell, styles.klassCell]}>
            <Text style={styles.headerTextLeft}>Klass</Text>
          </View>
        )}
        {columns.map((col, i) => (
          <View key={i} style={[styles.cell, styles.gradeCell, columnStyle(col), { width: gradeWidth }]}>
            <Text style={styles.headerText}>{col.label}</Text>
          </View>
        ))}
      </View>
      {students.map((s, rowIndex) => (
        <View key={s.id} style={rowIndex % 2 === 1 ? [styles.row, styles.rowShaded] : styles.row} wrap={false}>
          <View style={[styles.cell, styles.nameCell]}>
            <Text style={styles.nameText}>
              {s.lastName}, {s.firstName}
            </Text>
          </View>
          {showKlass && (
            <View style={[styles.cell, styles.klassCell]}>
              <Text style={styles.klassText}>{s.group}</Text>
            </View>
          )}
          {columns.map((col, i) => {
            const grade = cellGrade(dataByStudentId.get(s.id), course, col);
            return (
              <View key={i} style={[styles.cell, styles.gradeCell, columnStyle(col), { width: gradeWidth }]}>
                {grade ? <Text style={styles.gradeText}>{GRADE_LABELS[grade] ?? grade}</Text> : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function GroupOverviewPdfDocument({
  groupName,
  students,
  courses,
  assignments,
  studentTakesCourse,
  dataByStudentId,
}: {
  groupName: string;
  // In print order.
  students: OverviewStudent[];
  courses: CourseConfig[];
  assignments: Pick<Assignment, "id" | "course" | "name">[];
  studentTakesCourse: (student: OverviewStudent, course: string) => boolean;
  dataByStudentId: Map<string, StudentDataBundle>;
}) {
  const generatedOn = new Date().toLocaleDateString("sv-SE");
  const klasser = [...new Set(students.map((s) => s.group))].sort((a, b) => a.localeCompare(b, "sv"));
  const showKlass = klasser.length > 1;
  const takenCourses = courses
    .map((course) => ({
      course,
      columns: courseColumns(course, assignments),
      students: students.filter((s) => studentTakesCourse(s, course.name)),
    }))
    .filter((section) => section.students.length > 0);
  // A course with nothing to grade would just be a page with a name column,
  // so it's only mentioned by name on the first page.
  const sections = takenCourses.filter((section) => section.columns.length > 0);
  const ungradedCourses = takenCourses.filter((section) => section.columns.length === 0).map((s) => s.course.name);
  const ungradedNote =
    ungradedCourses.length > 0 ? (
      <Text style={styles.note}>Kurser utan uppgifter (visas inte): {ungradedCourses.join(", ")}</Text>
    ) : null;

  const header = (
    <View fixed>
      <Text style={styles.title}>{groupName}</Text>
      <Text style={styles.subtitle}>
        {students.length} elever · {klasser.length === 1 ? "Klass" : "Klasser"}: {klasser.join(", ")}
      </Text>
      <View style={styles.titleRule} />
    </View>
  );
  const footer = (
    <View style={styles.footer} fixed>
      <Text style={styles.footerText}>Utskriven: {generatedOn}</Text>
      <Text style={styles.footerText} render={({ pageNumber, totalPages }) => `Sida ${pageNumber}/${totalPages}`} />
    </View>
  );

  return (
    <Document title={`Gruppöversikt ${groupName}`}>
      {sections.length === 0 ? (
        <Page size="A4" orientation="landscape" style={styles.page}>
          {header}
          <Text style={styles.nameText}>
            {takenCourses.length === 0
              ? "Gruppen har inga aktiva elever som läser någon kurs."
              : "Gruppens kurser har inga uppgifter ännu."}
          </Text>
          {footer}
        </Page>
      ) : (
        sections.map(({ course, columns, students: courseStudents }, sectionIndex) => (
          <Page key={course.name} size="A4" orientation="landscape" style={styles.page}>
            {header}
            {sectionIndex === 0 && ungradedNote}
            {/* fixed: names the course on every page a long group spills onto. */}
            <Text style={styles.courseHeading} fixed>
              {course.name}
            </Text>
            {chunk(columns, MAX_GRADE_COLUMNS_PER_TABLE).map((tableColumns, i) => (
              <GradeTable
                key={i}
                course={course.name}
                columns={tableColumns}
                students={courseStudents}
                dataByStudentId={dataByStudentId}
                showKlass={showKlass}
              />
            ))}
            {footer}
          </Page>
        ))
      )}
    </Document>
  );
}
