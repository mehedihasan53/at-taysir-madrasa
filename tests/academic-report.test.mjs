import test from "node:test";
import assert from "node:assert/strict";
import { academicReport, sheetProps } from "../src/lib/academic-report.mjs";
import { originalClassSubjects } from "../src/lib/legacy-result-policy.mjs";
import { GRADING_SCALE } from "../reference/result-generator/src/data/madrasahData.js";
import { calculateResult } from "../reference/result-generator/src/utils/calculations.js";

const roster = [1, 2, 3].map((roll) => ({
  roll,
  enrollment_id: String(roll),
  student_code: "ST-000" + roll,
  student_name: "Synthetic",
}));
const bands = GRADING_SCALE.map((b) => ({
  min_percent: b.minimum,
  grade_point: b.points,
  label: b.grade,
}));
for (const [code, names] of Object.entries(originalClassSubjects)) {
  const subjects = names.map((name, i) => ({
    id: String(i),
    name,
    maximum_marks: 100,
    pass_marks: 33,
  }));
  const data = {
    exam: { status: "active" },
    klass: { code, name: code },
    subjects,
    roster,
    bands,
    originalRules: true,
    marks: [],
  };
  test(
    "Original marksheet, absence, shared rank and missing marks for " + code,
    () => {
      assert.equal(academicReport(data).status, "draft");
      const marks = roster.flatMap((r) =>
        subjects.map((s, i) => ({
          exam_subject_id: s.id,
          enrollment_id: r.enrollment_id,
          score: 80 - i,
          absent: false,
        })),
      );
      const partial = academicReport({ ...data, marks: marks.slice(1) });
      assert.equal(partial.status, "incomplete");
      assert.equal(partial.progress[0].entered, 2);
      assert.equal(partial.rows[0].gpa, null);
      assert.equal(partial.rows[0].details[0].score, null);
      assert.throws(() => sheetProps(partial.rows[0], data.exam, data.klass));
      Object.assign(marks.at(-1), { absent: true, score: null });
      const report = academicReport({ ...data, marks });
      assert.equal(report.status, "ready");
      assert.deepEqual(
        report.rows.map((r) => r.rank),
        [1, 1, null],
      );
      assert.equal(report.rows[2].gpa, 0);
      assert.equal(report.rows[2].passed, false);
      const props = sheetProps(report.rows[0], data.exam, data.klass);
      const expected = calculateResult(
        names,
        Object.fromEntries(
          names.map((name, i) => [name, { obtained: 80 - i }]),
        ),
      );
      assert.equal(props.result.totalMarks, expected.totalMarks);
      assert.equal(props.result.gpa, expected.gpa);
      assert.deepEqual(
        props.result.rows.map((r) => r.grade),
        expected.rows.map((r) => r.grade),
      );
      assert.equal(
        academicReport({ ...data, marks, exam: { status: "published" } })
          .status,
        "published",
      );
    },
  );
}
