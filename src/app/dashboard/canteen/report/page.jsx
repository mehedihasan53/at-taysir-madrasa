import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { academicLists } from "@/lib/academic-data";
import { db, checked } from "@/lib/db";
import { bangladeshToday, isUuid } from "@/lib/student-policy.mjs";
import { period, summarize } from "@/lib/canteen-report.mjs";
import { allRows, photos } from "@/lib/pos-data";
import { cents } from "@/lib/pos.mjs";
import Report from "@/components/CanteenReport";
import "@/styles/pos.css";
export const metadata = { title: "ক্যান্টিন হিসাব | Canteen statement" };
const count = { count: "exact" };
async function ledger(student, klass) {
  const invoices = await allRows(() => {
    let query = db()
      .from("canteen_student_invoices")
      .select(
        "id,student_id,student_name,student_code,class_name,roll,balance,amount,paid,created_at",
        count,
      )
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .order("id");
    if (student) query = query.eq("student_id", student);
    if (klass) query = query.eq("class_id", klass);
    return query;
  });
  const users = await allRows(() =>
    db()
      .from("users")
      .select("firebase_uid,name", count)
      .in("role", ["admin", "super_admin"])
      .order("firebase_uid"),
  );
  const operators = new Map(users.map((u) => [u.firebase_uid, u.name]));
  for (let i = 0; i < invoices.length; i += 40) {
    const batch = invoices.slice(i, i + 40),
      ids = batch.map((r) => r.id);
    const [purchases, payments] = await Promise.all([
      allRows(() =>
        db()
          .from("canteen_charges")
          .select(
            "id,invoice_id,recorded_at,amount,note,recorded_by,canteen_sales(lines)",
            count,
          )
          .in("invoice_id", ids)
          .eq("status", "posted")
          .order("id"),
      ),
      allRows(() =>
        db()
          .from("payments")
          .select(
            "id,invoice_id,paid_at,amount,received_by,method,receipt_number",
            count,
          )
          .in("invoice_id", ids)
          .eq("status", "posted")
          .order("id"),
      ),
    ]);
    for (const inv of batch) {
      const charges = purchases.filter((c) => c.invoice_id === inv.id),
        paid = payments.filter((r) => r.invoice_id === inv.id);
      const operator = (uid) => operators.get(uid) || "ID …" + uid.slice(-8);
      inv.events = charges.map((c) => ({
        at: c.recorded_at,
        operator: operator(c.recorded_by),
        amount: c.amount,
        note: c.note,
        lines: c.canteen_sales?.lines || c.canteen_sales?.[0]?.lines,
      }));
      const diff =
        cents(inv.amount) - charges.reduce((n, c) => n + cents(c.amount), 0);
      if (
        diff < 0 ||
        paid.reduce((n, c) => n + cents(c.amount), 0) !== cents(inv.paid)
      )
        throw Error("Ledger changed. Reload.");
      if (diff)
        inv.events.push({
          at: inv.created_at,
          amount: diff / 100,
          legacy: true,
        });
      inv.events.push(
        ...paid.map((r) => ({
          at: r.paid_at,
          amount: r.amount,
          operator: operator(r.received_by),
          payment: true,
          note: r.method + " · " + r.receipt_number,
        })),
      );
    }
  }
  return invoices;
}
export default async function Page({ searchParams }) {
  await requireAdmin();
  const p = await searchParams,
    today = bangladeshToday(),
    range = period(p, today);
  if ((p.student && !isUuid(p.student)) || (p.class && !isUuid(p.class)))
    notFound();
  const { classes } = await academicLists();
  const dueOnly =
    !p.student &&
    (p.scope === "due" || (!p.scope && !p.from && !p.month && !p.to));
  const rows = range
    ? summarize(await ledger(p.student, p.class), range, dueOnly)
    : [];
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40);
    const flags = await photos(chunk.map((r) => ({ student_id: r.id })));
    chunk.forEach((r, j) => {
      r.uuid = r.id;
      r.hasPhoto = flags[j].photo;
    });
  }
  return (
    <Report
      rows={rows}
      range={range}
      today={today}
      classes={classes.map(({ id, name }) => ({ id, name }))}
      student={p.student || ""}
      klass={p.class || ""}
      dueOnly={dueOnly}
    />
  );
}
