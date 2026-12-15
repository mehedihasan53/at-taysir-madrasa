import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { academicLists } from "@/lib/academic-data";
import { db, checked } from "@/lib/db";
import { monthValue } from "@/lib/canteen-policy.mjs";
import { isUuid, bangladeshToday } from "@/lib/student-policy.mjs";
import { allRows } from "@/lib/pos-data";
import { cents } from "@/lib/pos.mjs";
import { B, LocalDate } from "@/components/Locale";
import { PrintReceipt } from "@/components/FinanceUI";
import "@/styles/pos.css";
export const metadata = { title: "ক্যান্টিন হিসাব | Canteen statement" };
const base = "/dashboard/canteen/report";
const count = { count: "exact" };
async function detail(row) {
  const charges = await allRows(() =>
    db()
      .from("canteen_charges")
      .select("id,amount,note,purchased_on", count)
      .eq("invoice_id", row.id)
      .eq("status", "posted")
      .order("recorded_at")
      .order("id"),
  );
  const payments = await allRows(() =>
    db()
      .from("payments")
      .select("id,paid_at,amount,method,receipt_number", count)
      .eq("invoice_id", row.id)
      .eq("status", "posted")
      .order("paid_at")
      .order("id"),
  );
  const lines = new Map();
  for (let i = 0; i < charges.length; i += 40) {
    const result = await db()
      .from("canteen_sales")
      .select("charge_id,lines")
      .in(
        "charge_id",
        charges.slice(i, i + 40).map((c) => c.id),
      );
    if (result.error?.code === "PGRST205") break;
    for (const s of checked(result)) lines.set(s.charge_id, s.lines);
  }
  return (
    <section key={row.id}>
      <h2>
        {row.class_name} · {row.roll}
      </h2>
      <h3>
        <B bn="কেনাকাটা" en="Purchases" />
      </h3>
      {charges.map((c) => (
        <div key={c.id} className="pos-record">
          <time>{c.purchased_on}</time>
          <div>
            {lines.get(c.id)?.map((l, i) => (
              <div key={i}>
                <B bn={l.name} en={l.english || l.name} /> · {l.qty} × ৳
                {l.price}
              </div>
            )) ?? c.note}
          </div>
          <strong>৳{c.amount}</strong>
        </div>
      ))}
      <h3>
        <B bn="জমার রসিদ" en="Payments" />
      </h3>
      {payments.map((r) => (
        <div key={r.id} className="pos-record">
          <LocalDate value={r.paid_at} />
          <span>
            {r.method} · {r.receipt_number}
          </span>
          <strong>৳{r.amount}</strong>
        </div>
      ))}
      {!payments.length && "—"}
    </section>
  );
}
export default async function Page({ searchParams }) {
  await requireAdmin();
  const p = await searchParams,
    month = monthValue(p.month, bangladeshToday());
  if (p.student && !isUuid(p.student)) notFound();
  const student = p.student
    ? checked(
        await db()
          .from("canteen_student_directory")
          .select("student_name,student_code,student_id")
          .eq("student_id", p.student)
          .maybeSingle(),
      )
    : null;
  if (p.student && !student) notFound();
  const { classes } = await academicLists();
  const classId = classes.some((c) => c.id === p.class) ? p.class : "";
  const rows = await allRows(() => {
    let query = db()
      .from("canteen_student_invoices")
      .select("*", count)
      .eq("status", "open")
      .eq("billing_period", month)
      .order("class_name")
      .order("roll")
      .order("id");
    if (student) return query.eq("student_id", student.student_id);
    if (classId) query = query.eq("class_id", classId);
    return query;
  });
  const totals = new Map();
  for (const r of rows)
    totals.set(r.class_id, (totals.get(r.class_id) || 0) + cents(r.balance));
  const sum = (k) =>
    (rows.reduce((v, r) => v + cents(r[k]), 0) / 100).toFixed(2);
  return (
    <article className="pos pos-report">
      <header>
        <a href="/dashboard/canteen">
          ← <B bn="ক্যান্টিন" en="Canteen" />
        </a>
        <PrintReceipt />
      </header>
      <form className="pos-row">
        <input
          type="month"
          aria-label="মাস / Month"
          name="month"
          defaultValue={month}
          max={bangladeshToday().slice(0, 7)}
        />
        {student ? (
          <input type="hidden" name="student" value={student.student_id} />
        ) : (
          <select name="class" aria-label="ক্লাস / Class" defaultValue={classId}>
            <option value="">
              <B bn="সব ক্লাস" en="All classes" />
            </option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <button>
          <B bn="দেখুন" en="Show" />
        </button>
      </form>
      <section className="pos-box">
        <h1>
          {student ? (
            <B bn="ক্যান্টিন মাসিক বিবরণী" en="Monthly canteen statement" />
          ) : (
            <B bn="ক্লাসভিত্তিক ক্যান্টিন হিসাব" en="Canteen by class" />
          )}{" "}
          · {month}
        </h1>
        {student && (
          <h2>
            {student.student_name} · {student.student_code}
          </h2>
        )}
        <div className="pos-row">
          <span>
            <B bn="বিল" en="Billed" /> ৳{sum("amount")}
          </span>
          <span>
            <B bn="জমা" en="Paid" /> ৳{sum("paid")}
          </span>
          <strong>
            <B bn="বকেয়া" en="Due" /> ৳{sum("balance")}
          </strong>
        </div>
        {!rows.length && <B bn="এই মাসে বিল নেই" en="No bills this month" />}
        {student
          ? await Promise.all(rows.map(detail))
          : rows.map((r, index) => (
              <section key={r.id}>
                {rows[index - 1]?.class_id !== r.class_id && (
                  <h2>
                    {r.class_name} · <B bn="বকেয়া" en="Due" /> ৳
                    {(totals.get(r.class_id) / 100).toFixed(2)}
                  </h2>
                )}
                <div className="pos-record">
                  <span>
                    {r.class_name} · {r.roll}
                  </span>
                  <a
                    href={base + "?month=" + month + "&student=" + r.student_id}
                  >
                    {r.student_name} · {r.student_code}
                  </a>
                  <strong>৳{r.balance}</strong>
                </div>
              </section>
            ))}
      </section>
    </article>
  );
}
