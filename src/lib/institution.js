import "server-only";
import { db, checked } from "./db";
export async function institutionContact() {
  const row = checked(
    await db()
      .from("institution_settings")
      .select("head_mobile,version")
      .eq("singleton", true)
      .maybeSingle(),
  );
  if (row) return row;
  return { head_mobile: await headContact(), version: null };
}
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
