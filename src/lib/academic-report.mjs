import { databaseResults } from "./legacy-result-policy.mjs";

export function academicReport(data) {
  const rows = databaseResults(data);
  const progress = data.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    entered: rows.filter((r) =>
      r.details.some((d) => d.id === s.id && d.entered),
    ).length,
  }));
  const complete = rows.filter((r) => r.complete).length;
  return {
    rows,
    progress,
    complete,
    passed: rows.filter((r) => r.passed).length,
    status:
      data.exam.status === "published"
        ? "published"
        : complete === rows.length && rows.length
          ? "ready"
          : data.marks.length
            ? "incomplete"
            : "draft",
  };
}

export function sheetProps(row, exam, klass) {
  if (!row.complete) throw Error("Incomplete marks");
  return {
    student: {
      name: row.student_name,
      father: row.father || "",
      mother: row.mother || "",
      year: exam.academic_years?.name || "",
      className: klass.name,
      roll: String(row.roll),
    },
    result: {
      rows: row.details.map((d) => ({
        subject: d.name,
        fullMarks: Number(d.maximum_marks),
        maximum: d.highest ?? "—",
        obtained: d.absent ? "অনুপস্থিত" : d.score,
        grade: d.grade,
        passed: d.pass,
      })),
      totalMarks: row.total,
      possibleMarks: row.maximum,
      averageMarks: row.total / row.details.length,
      gpa: row.gpa,
      passed: row.passed,
    },
  };
}
