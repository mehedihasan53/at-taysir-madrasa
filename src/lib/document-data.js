import "server-only";
import { address } from "@/data/content";

async function headContact() {
  const heads = checked(
    await db()
      .from("teachers")
      .select("phone,designation")
      .eq("status", "active")
      .not("phone", "is", null)
      .order("id")
      .limit(1000),
  ).filter((t) =>
    [
      "head teacher",
      "headteacher",
      "headmaster",
      "headmistress",
      "প্রধান শিক্ষক",
      "প্রধান শিক্ষিকা",
    ].includes(t.designation?.trim().toLowerCase()),
  );
  return heads.length === 1 ? heads[0].phone : null;
}
import { db, checked } from "./db";
import { academicLists } from "./academic-data";
import { resultChoices } from "./result-data";
import { classesFor, orderedExams } from "./exam-selection.mjs";
import { defaultYear, photoPath } from "./student-policy.mjs";

function identity(student, roll, name = student.name) {
  return {
    id: student.id,
    code: student.student_id,
    name,
    roll,
    photo: photoPath(student.id, student.photo),
  };
}
function admitFields(exam) {
  return exam
    ? "roll,students!inner(id,student_id,name,photo)"
    : "roll,students!inner(id,student_id,name,photo,father,mother,guardian_phone,address)";
}
async function roster(exam, year, klass) {
  if (exam) {
    const snapshot = checked(
      await db()
        .from("exam_roster")
        .select(
          "student_name,roll,enrollments!inner(students!inner(id,student_id,photo))",
        )
        .eq("exam_id", exam.id)
        .eq("class_id", klass.id)
        .order("roll")
        .limit(201),
    );
    if (snapshot.length || exam.status === "published")
      return snapshot.map((r) =>
        identity(r.enrollments.students, r.roll, r.student_name),
      );
  }
  const enrolled = checked(
    await db()
      .from("enrollments")
      .select(admitFields(exam))
      .eq("academic_year_id", year.id)
      .eq("class_id", klass.id)
      .eq("status", "active")
      .eq("students.status", "active")
      .order("roll")
      .limit(201),
  );
  return enrolled.map(({ students: s, roll }) => ({
    ...identity(s, roll),
    ...(!exam && {
      father: s.father,
      mother: s.mother,
      guardian: s.guardian_phone,
      address: s.address,
      blood: s.blood_group ?? null,
    }),
  }));
}
export async function documentData(admit, params) {
  let years = [],
    exams = [],
    exam = null,
    year = null,
    classes = [];
  if (admit) {
    const options = await resultChoices();
    exams = orderedExams(
      options.exams.filter((e) => classesFor(options, e.id).length),
    );
    exam =
      exams.find((e) => e.id === params.exam) ??
      (!params.exam
        ? exams.filter((e) => e.status === "active").length === 1
          ? exams.find((e) => e.status === "active")
          : exams.length === 1
            ? exams[0]
            : null
        : null);
    if (exam) {
      year = { id: exam.academic_year_id, name: exam.academic_years.name };
      classes = classesFor(options, exam.id);
    }
  } else {
    const lists = await academicLists();
    years = lists.years
      .filter((y) => y.status === "active")
      .map(({ id, name }) => ({ id, name }));
    const chosen =
      years.find((y) => y.id === params.year) ??
      (!params.year
        ? defaultYear(lists.years.filter((y) => y.status === "active"))
        : null);
    if (chosen)
      year = {
        id: chosen.id,
        name: chosen.name,
        end: lists.years.find((y) => y.id === chosen.id).end_date,
      };
    classes = lists.classes
      .filter((c) => c.status === "active")
      .map(({ id, name }) => ({ id, name }));
  }
  const klass = classes.find((c) => c.id === params.class) ?? null;
  const rows = klass && year ? await roster(exam, year, klass) : [];
  // Match the enrollment limit used by academic operations. Never label a truncated export "All".
  return {
    years,
    year,
    exams,
    exam,
    classes,
    klass,
    institution:
      !admit && rows.length ? { address, head: await headContact() } : null,
    overflow: rows.length > 200,
    students: rows.length > 200 ? [] : rows,
  };
}
