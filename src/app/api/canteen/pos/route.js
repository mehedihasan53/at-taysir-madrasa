import { money } from "@/lib/finance-policy.mjs";
import { studentActor, fail } from "@/lib/student-api";
import { db } from "@/lib/db";
import { rateAllowed, readSmallJson } from "@/lib/security";
import { sameOrigin } from "@/lib/access";
import { isUuid } from "@/lib/student-policy.mjs";
import { validRequest } from "@/lib/pos.mjs";
import { lookup } from "@/lib/pos-data";
export async function POST(req) {
  try {
    if (!sameOrigin(req)) return fail("Forbidden", 403);
    const { action, data } = (await readSmallJson(req, 24000)) || {};
    const search = action === "lookup";
    const { user, response } = await studentActor(req, !search);
    if (response) return response;
    if (search) {
      if (!(await rateAllowed("pos-search", user.firebase_uid, 90, 30)))
        return fail("Slow down", 429);
      if (
        !data ||
        (data.student && !isUuid(data.student)) ||
        (data.classId && !isUuid(data.classId)) ||
        (!data.student &&
          !data.classId &&
          !(typeof data.q === "string" && data.q.trim() && data.q.length <= 80))
      )
        return fail("Invalid search", 400);
      return Response.json(await lookup(data), {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (action === "collect") {
      if (
        !isUuid(data?.student) ||
        !isUuid(data.request) ||
        !money(data.amount) ||
        !money(data.balance)
      )
        return fail("Invalid", 400);
      const r = await db().rpc("collect_canteen", {
        p_actor: user.firebase_uid,
        p_data: {
          student: data.student,
          request: data.request,
          amount: money(data.amount),
          balance: money(data.balance),
        },
      });
      if (r.error)
        return fail(
          "Collection failed",
          ["23514", "23505"].includes(r.error.code) ? 409 : 503,
        );
      return Response.json({
        ...r.data,
        student: await lookup({ student: data.student, collection: true }),
      });
    }
    if (!validRequest(action, data)) return fail("Invalid entry", 400);
    const r = await db().rpc("canteen_pos", {
      p_actor: user.firebase_uid,
      p_action: action,
      p_data: data,
    });
    if (!r.error && action === "sale") {
      const sale = await db()
        .from("canteen_sales")
        .select("lines,canteen_charges(recorded_at,status),payments(status)")
        .eq("charge_id", r.data.id)
        .single();
      if (sale.error) throw Error();
      const profile = await lookup({ student: data.student_id });
      return Response.json({ ...r.data, ...sale.data, profile });
    }
    if (!r.error) return Response.json(r.data);
    if (r.error.code === "42501") return fail("Forbidden", 403);
    if (
      ["23505", "23514", "23503", "22003", "22P02", "40001"].includes(
        r.error.code,
      )
    )
      return fail("Conflict", 409);
  } catch {}
  return fail("Not confirmed", 503);
}
