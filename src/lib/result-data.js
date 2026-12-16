import { databaseResults } from "./legacy-result-policy.mjs";
import "server-only";
import { db, checked } from "./db";
import { isUuid } from "./student-policy.mjs";
import { getOptions } from "./student-data";
import {
  ORIGINAL_SCALE_NAME,
  ORIGINAL_SCALE_VERSION,
  originalRulesMatch,
} from "./legacy-result-policy.mjs";
export async function resultOptions() {
  const [options, exams, subjects, scales, configured] = await Promise.all([
    getOptions(),
    db()
      .from("exams")
      .select(
        "id,name,status,revision,academic_year_id,grade_scale_id,academic_years(name)",
      )
      .order("name")
      .limit(500)
      .then(checked),
    db()
      .from("subjects")
      .select("id,code,name,status")
      .order("name")
      .limit(500)
      .then(checked),
    db()
      .from("grade_scales")
      .select(
        "id,name,version,status,grade_bands(label,min_percent,grade_point)",
      )
      .order("name")
      .limit(500)
      .then(checked),
    db()
      .from("exam_subjects")
      .select(
        "id,exam_id,class_id,subject_id,maximum_marks,pass_marks,subjects(name),classes(name)",
      )
      .limit(1000)
      .then(checked),
  ]);
  return { ...options, exams, subjects, scales, configured };
}
export async function resultChoices(activeOnly = false) {
  const [exams, classes] = await Promise.all([
    db()
      .from("exams")
      .select("id,name,status,academic_year_id,academic_years(name)")
      .in("status", activeOnly ? ["active"] : ["active", "published"])
      .order("name")
      .limit(500)
      .then(checked),
    db()
      .from("classes")
      .select("id,name,status")
      .order("sort_order")
      .then(checked),
  ]);
  // Marks entry uses the active class directory, even for older partial exam setups.
  if (activeOnly)
    return {
      marksEntry: true,
      exams,
      classes: classes.filter((c) => c.status === "active"),
      pairs: [],
    };
  const pairs = [];
  for (let offset = 0; ; offset += 500) {
    const page = checked(
      await db()
        .from("exam_subjects")
        .select("id,exam_id,class_id")
        .order("id")
        .range(offset, offset + 499),
    );
    pairs.push(...page);
    if (page.length < 500) break;
    if (offset >= 19500) throw Error("Exam configuration limit exceeded");
  }
  return { exams, classes, pairs };
}
export async function classResult(examId, classId, admin = false) {
  if (!isUuid(examId) || !isUuid(classId)) return null;
  const exam = checked(
    await db()
      .from("exams")
      .select(
        "id,name,status,revision,academic_year_id,grade_scale_id,academic_years(name),grade_scales(name,version)",
      )
      .eq("id", examId)
      .in("status", ["active", "published"])
      .maybeSingle(),
  );
  if (!exam) return null;
  const [subjects, roster, bands, klass] = await Promise.all([
    db()
      .from("exam_subjects")
      .select("id,maximum_marks,pass_marks,subjects(name)")
      .eq("exam_id", examId)
      .eq("class_id", classId)
      .order("subject_id")
      .then(checked),
    db()
      .from("exam_roster")
      .select(
        "enrollment_id,student_name,roll,enrollments!inner(students!inner(id,student_id,photo,father,mother))",
      )
      .eq("exam_id", examId)
      .eq("class_id", classId)
      .order("roll")
      .limit(201)
      .then(checked),
    db()
      .from("grade_bands")
      .select("label,min_percent,grade_point")
      .eq("scale_id", exam.grade_scale_id)
      .then(checked),
    db()
      .from("classes")
      .select("id,name,code")
      .eq("id", classId)
      .maybeSingle()
      .then(checked),
  ]);
  const originalRules =
    exam.grade_scales?.name === ORIGINAL_SCALE_NAME &&
    exam.grade_scales?.version === ORIGINAL_SCALE_VERSION;
  // Unstarted default exams use current enrollments until the first atomic save.
  if (
    klass &&
    subjects.length &&
    !roster.length &&
    exam.status === "active" &&
    exam.grade_scales?.name === ORIGINAL_SCALE_NAME
  ) {
    const enrolled = checked(
      await db()
        .from("enrollments")
        .select(
          "id,roll,students!inner(id,student_id,name,photo,father,mother)",
        )
        .eq("academic_year_id", exam.academic_year_id)
        .eq("class_id", classId)
        .eq("status", "active")
        .eq("students.status", "active")
        .order("roll")
        .limit(201),
    );
    for (const e of enrolled)
      roster.push({
        enrollment_id: e.id,
        student_name: e.students.name,
        roll: e.roll,
        enrollments: { students: e.students },
      });
  }
  if (
    !klass ||
    !subjects.length ||
    !roster.length ||
    roster.length > 200 ||
    subjects.length > 15
  )
    return null;
  const marks = [];
  const expected = subjects.length * roster.length;
  for (let offset = 0; offset < expected; offset += 500) {
    const page = checked(
      await db()
        .from("marks")
        .select("enrollment_id,exam_subject_id,score,absent,status")
        .in(
          "exam_subject_id",
          subjects.map((s) => s.id),
        )
        .eq("class_id", classId)
        .eq("status", "active")
        .order("exam_subject_id")
        .order("enrollment_id")
        .range(offset, offset + 499),
    );
    marks.push(...page);
    if (page.length < 500) break;
  }
  const latest = checked(
    await db()
      .from("exams")
      .select("revision,status")
      .eq("id", examId)
      .single(),
  );
  if (latest.revision !== exam.revision || latest.status !== exam.status)
    throw Error("Exam changed during read; refresh");
  const mapped = subjects.map((s) => ({ ...s, name: s.subjects?.name || "—" }));
  if (originalRules && !originalRulesMatch(mapped, bands, klass.code))
    throw Error("Original exam configuration invalid");
  return {
    exam,
    klass,
    subjects: mapped,
    roster: roster.map(({ enrollments, ...row }) => ({
      ...row,
      class_name: klass.name,
      ...(admin
        ? {
            father: enrollments.students.father,
            mother: enrollments.students.mother,
            uuid: enrollments.students.id,
            hasPhoto: !!enrollments.students.photo,
          }
        : {}),
      student_code: enrollments.students.student_id,
    })),
    bands,
    marks,
    originalRules,
  };
}

export async function studentReports(id) {
  if (!isUuid(id)) return [];
  const entries = checked(
    await db()
      .from("exam_roster")
      .select("exam_id,class_id,enrollment_id,enrollments!inner(student_id)")
      .eq("enrollments.student_id", id),
  );
  const history = [];
  for (let i = 0; i < entries.length; i += 3) {
    await Promise.all(
      entries.slice(i, i + 3).map(async (e) => {
        const data = await classResult(e.exam_id, e.class_id, true);
        if (!data) return;
        const row = databaseResults(data).find(
          (r) => r.enrollment_id === e.enrollment_id,
        );
        if (row)
          history.push({
            row,
            exam: data.exam,
            klass: data.klass,
            originalRules: data.originalRules,
          });
      }),
    );
  }
  return history.sort((a, b) =>
    b.exam.academic_years.name.localeCompare(
      a.exam.academic_years.name,
      undefined,
      { numeric: true },
    ),
  );
}
