import { bangladeshToday, validDate } from "./student-policy.mjs";
import { cents } from "./pos.mjs";
export const taka = (n) => "৳" + (n / 100).toFixed(2);
export function period(p, today = bangladeshToday()) {
  const month = p.month;
  if (
    month &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
    validDate(month + "-01") &&
    month <= today.slice(0, 7)
  ) {
    const last = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
    )
      .toISOString()
      .slice(0, 10);
    return { from: month + "-01", to: last < today ? last : today, month };
  }
  const from = p.from || "",
    to = p.to || today;
  if (
    (from && !validDate(from)) ||
    !validDate(to) ||
    from > to ||
    to > today ||
    month
  )
    return null;
  return { from, to, month: "" };
}
export function summarize(invoices, range, dueOnly) {
  const byStudent = new Map();
  for (const i of invoices) {
    const key = i.student_id;
    if (!byStudent.has(key))
      byStudent.set(key, {
        id: key,
        roll: i.roll,
        class_name: i.class_name,
        student_name: i.student_name,
        student_code: i.student_code,
        label: [i.student_name, i.student_code, i.class_name, i.roll].join(
          " · ",
        ),
        opening: 0,
        purchases: 0,
        paid: 0,
        events: [],
        current: 0,
      });
    const r = byStudent.get(key);
    r.current += cents(i.balance);
    for (const e of i.events) {
      const date = bangladeshToday(new Date(e.at)),
        n = cents(e.amount);
      if (date < range.from) r.opening += e.payment ? -n : n;
      else if (date <= range.to) {
        r[e.payment ? "paid" : "purchases"] += n;
        r.events.push(e);
      }
    }
  }
  return [...byStudent.values()]
    .map((r) => ({
      ...r,
      closing: r.opening + r.purchases - r.paid,
      events: r.events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    }))
    .filter((r) => (dueOnly ? r.current > 0 : r.events.length || r.opening));
}
export function feeGroups(rows) {
  return ["canteen_arrears", "monthly", "exam", "other"].map((code) => {
    const invoices = rows.filter(
      (r) =>
        (["canteen_arrears", "monthly", "exam"].includes(r.fee_code)
          ? r.fee_code
          : "other") === code,
    );
    return {
      code,
      invoices,
      total: invoices.reduce((n, i) => n + cents(i.balance), 0),
    };
  });
}
