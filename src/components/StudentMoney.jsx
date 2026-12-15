import { db } from "@/lib/db";
import { allRows } from "@/lib/pos-data";
import { feeGroups, taka } from "@/lib/canteen-report.mjs";
import { B } from "./Locale";
export default async function StudentMoney({ id }) {
  const enrolled = await allRows(() =>
    db()
      .from("enrollments")
      .select("id", { count: "exact" })
      .eq("student_id", id)
      .order("id"),
  );
  const groups = feeGroups(
    enrolled.length
      ? await allRows(() =>
          db()
            .from("finance_invoice_balances")
            .select("id,fee_name,fee_code,billing_period,balance,amount,paid", {
              count: "exact",
            })
            .in(
              "enrollment_id",
              enrolled.map((e) => e.id),
            )
            .eq("status", "open")
            .order("created_at", { ascending: false })
            .order("id"),
        )
      : [],
  );
  return (
    <section className="dash-panel">
      <h2>
        <B bn="আর্থিক সারসংক্ষেপ" en="Financial summary" />
      </h2>
      {groups.map(({ code, total, invoices }, i) => (
        <details key={code}>
          <summary style={{ cursor: "pointer", padding: "10px 0" }}>
            <B
              bn={["ক্যান্টিন", "মাসিক বেতন", "পরীক্ষা", "অন্যান্য"][i]}
              en={["Canteen", "Monthly tuition", "Exams", "Other fees"][i]}
            />{" "}
            · <strong>{taka(total)}</strong>
          </summary>
          {i === 0 && (
            <a
              className="dash-button"
              href={"/dashboard/canteen/report?student=" + id}
            >
              <B bn="বিবরণী" en="Statement" />
            </a>
          )}
          {!invoices.length && <B bn="কোনো বিল নেই" en="No invoices" />}
          {invoices.map((r) => (
            <p key={r.id}>
              <a href={"/dashboard/finance/invoice/" + r.id}>
                {r.fee_name} · {r.billing_period} · ৳{r.amount} ·{" "}
                <B bn="জমা" en="Paid" /> ৳{r.paid} →
              </a>
            </p>
          ))}
        </details>
      ))}
      <h3>
        <B bn="মোট বকেয়া" en="Total outstanding" /> ·{" "}
        {taka(groups.reduce((sum, g) => sum + g.total, 0))}
      </h3>
    </section>
  );
}
