import { NextResponse } from "next/server";
import { studentActor, fail, dbFailure } from "@/lib/student-api";
import { db } from "@/lib/db";
import { readSmallJson } from "@/lib/security";
import { institutionMobile, isUuid } from "@/lib/student-policy.mjs";

export async function POST(req) {
  try {
    const { user, response } = await studentActor(req);
    if (response) return response;
    const body = await readSmallJson(req, 1024);
    const mobile = institutionMobile(body?.mobile);
    if (
      mobile === undefined ||
      (body.version !== null && !isUuid(body.version))
    )
      return fail("Invalid settings", 400);
    const { data, error } = await db().rpc("save_institution_settings", {
      p_actor: user.firebase_uid,
      p_mobile: mobile,
      p_version: body.version,
    });
    if (error) return dbFailure(error);
    const saved = await db()
      .from("institution_settings")
      .select("head_mobile,version")
      .eq("singleton", true)
      .maybeSingle();
    if (saved.error || !saved.data || !data)
      return fail("Save not confirmed", 503);
    if (saved.data.version !== data || saved.data.head_mobile !== mobile)
      return fail("Settings changed", 409);
    return NextResponse.json({
      version: saved.data.version,
      mobile: saved.data.head_mobile,
    });
  } catch {
    return fail("Could not save settings", 503);
  }
}
