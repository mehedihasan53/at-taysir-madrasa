import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resultActor, resultFailure } from "@/lib/result-api";
import { fail } from "@/lib/student-api";
import { readSmallJson } from "@/lib/security";
import { validateMarks } from "@/lib/result-policy.mjs";
export const runtime = "nodejs";
export async function POST(req) {
  try {
    const { user, response } = await resultActor(req, false);
    if (response) return response;
    const raw = await readSmallJson(req, 480000);
    const b = validateMarks(raw);
    if (!b) return fail("Invalid marks.", 400);
    if (raw.correction !== undefined) {
      if (!["admin", "super_admin"].includes(user.role))
        return fail("Permission denied.", 403);
      if (
        typeof raw.correction !== "string" ||
        raw.correction.trim().length < 3 ||
        raw.correction.length > 300 ||
        b.cells.length !== 1
      )
        return fail("Invalid correction.", 400);
      const result = await db().rpc("correct_published_mark", {
        p_actor: user.firebase_uid,
        p_exam: b.exam_id,
        p_class: b.class_id,
        p_revision: b.revision,
        p_cell: b.cells[0],
        p_reason: raw.correction,
      });
      return result.error
        ? resultFailure(result.error)
        : NextResponse.json({ revision: result.data });
    }
    const r = await db().rpc("save_madrasa_marks", {
      p_actor: user.firebase_uid,
      p_exam: b.exam_id,
      p_class: b.class_id,
      p_revision: b.revision,
      p_cells: b.cells,
    });
    return r.error
      ? resultFailure(r.error)
      : NextResponse.json({ revision: r.data });
  } catch {
    return fail("Server unavailable.", 503);
  }
}
