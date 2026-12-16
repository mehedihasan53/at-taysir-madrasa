"use client";
import { useState, useRef } from "react";
import { useLocale } from "./Locale";
import Logo from "./Logo";
import {
  useMutation,
  Method,
  Feedback,
  FormButton,
  requestFor,
  Taka,
  FinanceLabel,
} from "./FinanceUI";
import { money } from "@/lib/finance-policy.mjs";
import { cashRows, reportPeriod } from "@/lib/cashbook.mjs";

function Download({ title, period, lines, filename }) {
  const { pick } = useLocale(),
    logo = useRef(null);
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      await (
        await import("@/lib/canteen-pdf")
      ).downloadPDF({
        logo: logo.current.querySelector("svg"),
        title,
        period,
        generated: new Date().toLocaleString("en-GB", {
          timeZone: "Asia/Dhaka",
        }),
        lines,
        filename,
      });
    } catch {
      alert(pick("PDF তৈরি করা যায়নি।", "PDF generation failed."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <span hidden ref={logo}>
        <Logo />
      </span>
      <button
        type="button"
        className="dash-button"
        disabled={busy}
        onClick={download}
      >
        {busy ? "…" : pick("PDF ডাউনলোড", "Download PDF")}
      </button>
    </>
  );
}
export function CashShortcut() {
  const { pick } = useLocale();
  return (
    <a
      href="#cash"
      onClick={() => {
        document.getElementById("cash").open = true;
      }}
    >
      {pick("দান ও আয়-ব্যয়", "Donations & cash")}
    </a>
  );
}
export function Report({ summary, range, today, filters }) {
  const { pick, lang } = useLocale(),
    rows = cashRows(summary, pick, lang),
    period = range.from + " — " + range.to,
    title = pick("আয়-ব্যয়ের হিসাব", "Cash flow");
  const [dates, setDates] = useState(range);
  async function excel() {
    try {
      const { workbook } = await import("@/lib/finance-xlsx.mjs");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(
          [
            workbook([
              ["At-Taysir Hifz Madrasa"],
              [title, period],
              [pick("খাত", "Category"), "BDT"],
              ...rows,
            ]),
          ],
          {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        ),
      );
      a.download = "Finance-" + range.from + "-" + range.to + ".xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      alert(pick("ফাইল তৈরি করা যায়নি।", "Export failed."));
    }
  }
  return (
    <section className="dash-panel finance-panel">
      <h2>
        {title} · {period}
      </h2>
      <div className="finance-actions">
        {[
          ["day", "আজ", "Today"],
          ["month", "চলতি মাস", "This month"],
          ["year", "চলতি বছর", "This year"],
        ].map(([mode, bn, en]) => (
          <a
            key={mode}
            className="dash-button"
            href={
              "?" +
              new URLSearchParams({ ...filters, ...reportPeriod(today, mode) })
            }
          >
            {pick(bn, en)}
          </a>
        ))}
      </div>
      <form
        className="finance-filter"
        onSubmit={(e) => {
          if (
            (Date.parse(dates.to) - Date.parse(dates.from)) / 86400000 >
            366
          ) {
            e.preventDefault();
            alert(pick("সর্বোচ্চ ৩৬৭ দিন বেছে নিন।", "Select up to 367 days."));
          }
        }}
      >
        {Object.entries(filters).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {["from", "to"].map((k) => (
          <label key={k}>
            {k === "from" ? pick("থেকে", "From") : pick("পর্যন্ত", "To")}
            <input
              type="date"
              required
              name={k}
              value={dates[k]}
              min={k === "to" ? dates.from : undefined}
              onChange={(e) => setDates({ ...dates, [k]: e.target.value })}
            />
          </label>
        ))}
        <button className="dash-button">{pick("দেখুন", "Apply")}</button>
      </form>
      <div className="finance-cards">
        {rows.slice(0, 5).map(([name, v]) => (
          <div className="finance-card" key={name}>
            <small>{name}</small>
            <strong>
              <Taka value={v} />
            </strong>
          </div>
        ))}
      </div>
      <small>
        {pick(
          "রেকর্ড করা আদায় ও খরচের ভিত্তিতে স্থিতি। তহবিলের অঙ্ক মোটের অন্তর্ভুক্ত।",
          "Balances use recorded payments and expenses. Funds are included in totals.",
        )}
      </small>
      <div className="finance-actions">
        <Download
          title={title}
          period={period}
          filename={"Finance-" + range.from + "-" + range.to + ".pdf"}
          lines={rows.map(([label, n], i) => [
            label + " · BDT " + n.toFixed(2),
            i < 5,
          ])}
        />
        <button type="button" className="dash-button" onClick={excel}>
          Excel
        </button>
      </div>
      <details>
        <summary>{pick("খাত ও তহবিলের হিসাব", "Categories & funds")}</summary>
        {rows.slice(5).map(([label, v], i) => (
          <p key={i}>
            {label} · <Taka value={v} />
          </p>
        ))}
        {rows.length === 5 && pick("লেনদেন নেই", "No transactions")}
      </details>
    </section>
  );
}

export function Payroll({ summary: { staff, salaries }, today }) {
  const { pick } = useLocale(),
    m = useMutation();
  const [month, setMonth] = useState(today.slice(0, 7)),
    [teacher, setTeacher] = useState(
      staff[0]?.id || salaries[0]?.teacher_id || "",
    );
  const bill = salaries.find(
    (b) => b.teacher_id === teacher && b.period.slice(0, 7) === month,
  );
  const due = salaries.filter((s) => s.due > 0);
  const inactive = salaries.filter(
    (s, i) =>
      !staff.some((t) => t.id === s.teacher_id) &&
      salaries.findIndex((r) => r.teacher_id === s.teacher_id) === i,
  );
  const person = staff.find((t) => t.id === teacher);
  async function submit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget)),
      amount = money(d.amount);
    if (!amount || (bill && Number(amount) > bill.due))
      return alert(pick("সঠিক পরিমাণ দিন", "Invalid amount"));
    if (
      !confirm(
        (bill ? pick("পরিশোধ", "Pay") : pick("বেতন নির্ধারণ", "Set salary")) +
          " · " +
          (person?.name || bill?.name) +
          " · " +
          month +
          " · ৳ " +
          amount +
          "?",
      )
    )
      return;
    if (!bill) return m.run("salary", { teacher, month, amount });
    const data = {
        salary: bill.id,
        expected_due: money(bill.due),
        amount,
        method: d.method,
      },
      r = requestFor("salary_payment", data);
    await m.run("salary_payment", { ...data, request_id: r.id }, () =>
      r.clear(),
    );
  }
  return (
    <details id="payroll" className="create-record">
      <summary>
        {pick("শিক্ষক বেতন", "Teacher salary")} · {pick("মোট বাকি", "Total due")}{" "}
        <Taka
          value={due.reduce((sum, b) => sum + Math.round(b.due * 100), 0) / 100}
        />
      </summary>
      <section className="dash-panel finance-panel">
        {due.length > 0 && (
          <label className="finance-filter">
            {pick("বকেয়া থেকে বাছুন", "Select outstanding salary")}
            <select
              value={bill?.due ? bill.id : ""}
              onChange={(e) => {
                const b = due.find((s) => s.id === e.target.value);
                if (b) {
                  setMonth(b.period.slice(0, 7));
                  setTeacher(b.teacher_id);
                }
              }}
            >
              <option value="">—</option>
              {due.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · {b.period.slice(0, 7)} · ৳ {b.due}
                </option>
              ))}
            </select>
          </label>
        )}
        <form className="finance-form" onSubmit={submit}>
          <fieldset disabled={m.busy}>
            <div className="finance-fields">
              <label>
                {pick("শিক্ষক", "Teacher")}
                <select
                  required
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                >
                  {[...staff, ...inactive].map((t) => (
                    <option
                      key={t.teacher_id || t.id}
                      value={t.teacher_id || t.id}
                    >
                      {t.name} {t.designation || ""}
                      {[...staff, ...inactive].filter((r) => r.name === t.name)
                        .length > 1 &&
                        " · " + (t.teacher_id || t.id).slice(0, 6)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {pick("বেতনের মাস", "Salary month")}
                <input
                  type="month"
                  required
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </label>
              {(!bill ? person : bill.due > 0) && (
                <>
                  <label>
                    {bill
                      ? pick("এখন পরিশোধ", "Pay now")
                      : pick("মাসিক বেতন", "Monthly salary")}{" "}
                    (৳)
                    <input
                      key={teacher + month + bill?.due}
                      name="amount"
                      required
                      inputMode="decimal"
                      defaultValue={bill?.due ?? ""}
                    />
                  </label>
                  {bill && <Method />}
                </>
              )}
            </div>
            {bill && (
              <p>
                {pick("বেতন", "Salary")} <Taka value={bill.amount} /> ·{" "}
                {pick("পরিশোধিত", "Paid")}{" "}
                <Taka value={bill.amount - bill.due} /> · {pick("বাকি", "Due")}{" "}
                <Taka value={bill.due} />
              </p>
            )}
            {(!bill ? person : bill.due > 0) ? (
              <FormButton busy={m.busy}>
                {bill
                  ? pick("পরিশোধ করুন", "Pay salary")
                  : pick("বেতন নির্ধারণ", "Set salary")}
              </FormButton>
            ) : (
              !bill && pick("সক্রিয় শিক্ষক বাছুন", "Select an active teacher")
            )}
          </fieldset>
        </form>
        <Feedback message={m.message} />
        {bill?.payments.map((p) => (
          <small key={p.id}>
            {p.date} · <FinanceLabel value={p.method} /> ·{" "}
            <Taka value={p.amount} />
          </small>
        ))}
        {bill && bill.payments.length > 0 && (
          <Download
            title={pick("বেতন স্লিপ", "Salary slip")}
            period={month}
            filename={"Salary-" + month + "-" + bill.id.slice(0, 8) + ".pdf"}
            lines={[
              [bill.name, true],
              [pick("বেতন", "Salary") + " · BDT " + bill.amount.toFixed(2)],
              ...bill.payments.map((p) => [
                p.date +
                  " · " +
                  p.method +
                  " · BDT " +
                  p.amount.toFixed(2) +
                  " · " +
                  p.id,
              ]),
              [
                pick("পরিশোধিত", "Paid") +
                  " · BDT " +
                  (bill.amount - bill.due).toFixed(2),
                true,
              ],
              [pick("বাকি", "Due") + " · BDT " + bill.due.toFixed(2), true],
            ]}
          />
        )}
      </section>
    </details>
  );
}
