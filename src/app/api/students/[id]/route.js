import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { studentActor, fail, dbFailure, validVersion } from "@/lib/student-api";
import { readSmallJson } from "@/lib/security";
import {
  isUuid,
  validateStudent,
  validateEnrollment,
} from "@/lib/student-policy.mjs";
export const runtime = "nodejs";
export async function PATCH(req, { params }) {
  try {
    const { user, response } = await studentActor(req);
    if (response) return response;
    const { id } = await params;
    if (!isUuid(id)) return fail("শিক্ষার্থী পাওয়া যায়নি।", 404);
    const b = await readSmallJson(req);
    if (!b || !validVersion(b.version)) return fail("পেজ রিফ্রেশ করুন।", 400);
    let data = null,
      enrollment = null,
      enrollmentId = null;
    if (b.mode === "edit") {
      data = validateStudent(b);
      if (!data) return fail("শিক্ষার্থীর তথ্য সঠিকভাবে দিন।", 400);
      if (b.enrollment != null) {
        enrollment = validateEnrollment(b.enrollment);
        enrollmentId = b.enrollment.id;
        if (!enrollment || !isUuid(enrollmentId))
          return fail("ক্লাস বা রোল সঠিক নয়।", 400);
      }
    } else if (b.mode === "enroll") {
      enrollment = validateEnrollment(b.enrollment);
      if (!enrollment) return fail("শিক্ষাবর্ষ, ক্লাস ও রোল দিন।", 400);
    } else return fail("Invalid operation", 400);
    const result = await db().rpc("save_student_admission", {
      p_actor: user.firebase_uid,
      p_id: id,
      p_version: b.version,
      p_data: data,
      p_enrollment: enrollment,
      p_enrollment_id: enrollmentId,
    });
    if (result.error) return dbFailure(result.error);
    if (result.data !== id) return fail("সংরক্ষণ নিশ্চিত করা যায়নি।", 503);
    if (data && Object.hasOwn(data, "blood_group")) {
      const saved = await db()
        .from("students")
        .select("blood_group")
        .eq("id", id)
        .maybeSingle();
      if (saved.error || !saved.data)
        return fail("সংরক্ষণ নিশ্চিত করা যায়নি। পেজ রিফ্রেশ করে দেখুন।", 503);
      if (saved.data.blood_group !== data.blood_group)
        return fail("রক্তের গ্রুপ মেলেনি। পেজ রিফ্রেশ করে আবার দেখুন।", 409);
    }
    return NextResponse.json({ id: result.data });
  } catch {
    return fail("শিক্ষার্থীর তথ্য পরিবর্তন করা যায়নি।", 503);
  }
}
