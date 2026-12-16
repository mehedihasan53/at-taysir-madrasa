export const categories = {
  income: [
    ["Donation", "দান"],
    ["Grant", "অনুদান"],
    ["Rent received", "ভাড়া প্রাপ্তি"],
    ["Other income", "অন্যান্য আয়"],
  ],
  expense: [
    ["Utilities", "বিদ্যুৎ ও পানি"],
    ["Rent", "ভাড়া"],
    ["Supplies", "শিক্ষা উপকরণ"],
    ["Food", "খাবার"],
    ["Maintenance", "রক্ষণাবেক্ষণ"],
    ["Other expense", "অন্যান্য ব্যয়"],
  ],
};
export const categoryLabel = (key, lang) =>
  lang === "bn"
    ? [
        ...categories.income,
        ...categories.expense,
        ["Teacher salary", "শিক্ষক বেতন"],
      ].find(([k]) => k === key)?.[1] || key
    : key;
export function reportPeriod(today, mode) {
  return {
    from:
      mode === "year"
        ? today.slice(0, 4) + "-01-01"
        : mode === "month"
          ? today.slice(0, 7) + "-01"
          : today,
    to: today,
  };
}
export function cashRows(summary, pick, lang) {
  const rows = [
    [pick("প্রারম্ভিক স্থিতি", "Opening balance"), summary.opening],
    [pick("মোট আয়", "Total income"), summary.totalIncome],
    [pick("ব্যয়", "Expenses"), summary.expense],
    [pick("নিট প্রবাহ", "Net cash flow"), summary.net],
    [pick("সমাপনী স্থিতি", "Closing balance"), summary.closing],
  ];
  const labels = {
    fees: pick("ফি ও ক্যান্টিন", "Fees & canteen"),
    income: pick("অন্য আয়", "Other income"),
    expense: pick("ব্যয়", "Expenses"),
  };
  for (const r of summary.details)
    rows.push([
      labels[r.kind] + " · " + categoryLabel(r.category, lang),
      r.total,
    ]);
  for (const f of summary.funds)
    for (const [k, name] of [
      ["opening", 0],
      ["income", 1],
      ["expense", 2],
      ["closing", 4],
    ])
      rows.push([
        pick("তহবিল", "Fund") + " · " + f.fund + " · " + rows[name][0],
        f[k],
      ]);
  return rows;
}
