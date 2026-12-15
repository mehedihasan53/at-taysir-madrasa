import { sessionUser, sameOrigin } from "@/lib/access";
import { rateAllowed, readSmallJson } from "@/lib/security";
import { fail } from "@/lib/student-api";
import {
  isUuid,
  isAdminRole,
  studentStatuses,
  asciiDigits,
} from "@/lib/student-policy.mjs";
import { canTrackHifz } from "@/lib/hifz-policy.mjs";
import { db } from "@/lib/db";
import { allRows, photos } from "@/lib/pos-data";
import { indexStudent, suggestions } from "@/lib/pos.mjs";

function source({ scope, year, klass, status, mode }, admin) {
  const count = { count: "exact" };
  const client = db();
  let query;
  if (scope === "students") {
    query = client
      .from("enrollments")
      .select(
        "id,roll,classes(name),students!inner(id,name,student_id,guardian_phone,status)",
        count,
      )
      .eq("academic_year_id", year);
    if (studentStatuses.includes(status))
      query = query.eq("students.status", status);
  } else if (scope === "finance") {
    // Invoice enrollment can differ from the student's current class.
    query = client
      .from("finance_invoice_balances")
      .select(
        "id,student_name,student_code,roll,class_name,enrollment_id",
        count,
      )
      .eq("academic_year_id", year)
      .eq("status", status === "void" ? "void" : "open");
    if (status === "due") query = query.gt("balance", 0);
    if (status === "paid") query = query.eq("balance", 0);
  } else if (scope === "hifz") {
    query = client
      .from("hifz_directory")
      .select(
        "enrollment_id,student_id,student_code,student_name,roll,class_name",
        count,
      )
      .eq("academic_year_id", year);
    if (!admin || mode !== "all") query = query.eq("member_status", "active");
  } else {
    query = client
      .from("canteen_student_directory")
      .select("student_id,student_code,student_name,roll,class_name", count);
  }
  if (klass) query = query.eq("class_id", klass);
  return query.order(
    scope === "hifz"
      ? "enrollment_id"
      : scope === "ledger"
        ? "student_id"
        : "id",
  );
}
// Bound repeated scans to one short-lived roster per actor and filter set.
const rosters = new Map();
async function roster(body, user, admin) {
  const key = JSON.stringify([
    user.firebase_uid,
    user.role,
    body.scope,
    body.year,
    body.klass,
    body.status,
    body.mode,
  ]);
  const now = Date.now();
  for (const [k, v] of rosters) if (v.expires <= now) rosters.delete(k);
  if (!rosters.has(key)) {
    if (rosters.size >= 16) rosters.delete(rosters.keys().next().value);
    const data = allRows(() => source(body, admin));
    rosters.set(key, { expires: now + 10000, data });
    data.catch(() => {
      if (rosters.get(key)?.data === data) rosters.delete(key);
    });
  }
  return rosters.get(key).data;
}
export async function POST(req) {
  try {
    if (!sameOrigin(req)) return fail("Forbidden", 403);
    const user = await sessionUser(req.cookies.get("madrasa_session")?.value);
    const body = await readSmallJson(req, 2048);
    const admin = isAdminRole(user?.role);
    if (!admin && !(body?.scope === "hifz" && canTrackHifz(user?.role)))
      return fail("Forbidden", 403);
    if (
      !body ||
      !["students", "finance", "hifz", "ledger"].includes(body.scope) ||
      typeof body.q !== "string" ||
      !body.q.trim() ||
      body.q.length > 100 ||
      (body.scope !== "ledger" && !isUuid(body.year)) ||
      (body.klass && !isUuid(body.klass)) ||
      (body.scope === "finance" && !body.klass)
    )
      return fail("Invalid search", 400);
    if (!(await rateAllowed("student-lookup", user.firebase_uid, 90, 30)))
      return fail("Slow down", 429);
    const rows = await roster(body, user, admin);
    const unique = new Map();
    const phone = asciiDigits(body.q).replace(/[ ()+-]/g, "");
    for (const row of rows) {
      const s = row.students;
      const item = s
        ? {
            student_id: s.id,
            student_name: s.name,
            student_code: s.student_id,
            roll: row.roll,
            class_name: row.classes?.name,
          }
        : row;
      unique.set(item.student_code, {
        ...item,
        phoneMatch:
          !!s &&
          /^\d{5,}$/.test(phone) &&
          asciiDigits(s.guardian_phone).includes(phone),
      });
    }
    const list = [...unique.values()];
    const hits = suggestions(list.map(indexStudent), body.q);
    for (const s of list)
      if (s.phoneMatch && !hits.includes(s) && hits.length < 10) hits.push(s);
    const matches = hits.map(
      ({ student_id, student_name, student_code, roll, class_name }) => ({
        student_id,
        student_name,
        student_code,
        roll,
        class_name,
      }),
    );
    if (body.scope === "finance" && matches.length) {
      const r = await db()
        .from("students")
        .select("id,student_id")
        .in(
          "student_id",
          matches.map((s) => s.student_code),
        );
      if (r.error) throw Error();
      for (const s of matches)
        s.student_id = r.data.find((i) => i.student_id === s.student_code)?.id;
    }
    return Response.json(
      admin
        ? await photos(matches)
        : matches.map((r) => ({ ...r, student_id: undefined })),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail("Search unavailable", 503);
  }
}
