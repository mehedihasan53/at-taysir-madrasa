import test from "node:test";
import assert from "node:assert/strict";
import {
  indexStudent,
  suggestions,
  validRequest,
  bill,
} from "../src/lib/pos.mjs";
const rows = ["আব্দুল রহিম", "Karim", "রহমান"].map((student_name, i) =>
  indexStudent({ student_name, student_code: "AT-120" + i, roll: i + 5 }),
);
test("POS cross-script, one character, typo, code and roll", () => {
  for (const q of ["র", "R"])
    assert.ok(suggestions(rows, q).some((s) => s.roll === 5));
  for (const q of [
    "রহিম",
    "Rahim",
    "rohIm",
    "Rahimm",
    "Rahin",
    "রহি",
    "AT-১২০০",
    "৫",
    "5",
  ])
    assert.equal(suggestions(rows, q)[0]?.roll, 5, q);
  assert.equal(suggestions(rows, "করিম")[0].roll, 6);
  assert.deepEqual(suggestions(rows, "   "), []);
});
const id = "01234567-89ab-cdef-1234-567890abcdef";
const sale = {
  student_id: id,
  enrollment_id: id,
  request_id: id,
  lines: [
    { id, revision: 1, price: "10.25", qty: 2 },
    { name: "custom", price: "০.২", qty: 1 },
  ],
  total: "20.70",
  paid: "0",
};
test("POS exact cents and allowed payments", () => {
  assert.equal(bill(sale.lines), 2070);
  assert.ok(validRequest("sale", sale));
  for (const method of ["cash", "bank", "bkash", "nagad", "other"])
    for (const paid of ["10", "20.70"])
      assert.ok(validRequest("sale", { ...sale, method, paid }));
  for (const bad of [
    { total: 21 },
    { paid: 21, method: "cash" },
    { paid: 1, method: "x" },
    { lines: [] },
    { student_id: null },
    { lines: [{ name: "x", qty: -1, price: "10" }] },
  ])
    assert.ok(!validRequest("sale", { ...sale, ...bad }));
});

import { productMatches } from "../src/lib/pos.mjs";
test("active catalog matches Bengali, English and Banglish", () => {
  for (const [name, english, query] of [
    ["কেক", "Cake", "kek"],
    ["বিস্কুট", "Biscuits", "biskut"],
    ["খাতা", "Notebook", "khata"],
  ]) {
    const item = { name, english, active: true };
    for (const q of [name, english.slice(0, -1), query, query[0]])
      assert.deepEqual(productMatches([{ ...item, active: false }, item], q), [
        item,
      ]);
  }
});

import { period, summarize, feeGroups } from "../src/lib/canteen-report.mjs";
test("Dhaka midnight, opening, closed history and current dues", () => {
  const r = period({ month: "2026-02" }, "2026-03-01");
  assert.equal(r.to, "2026-02-28");
  assert.equal(period({ from: "2026-02-28", to: "2026-02-01" }), null);
  const invoices = [
    {
      student_id: "a",
      balance: 0,
      events: [
        { amount: 10, at: "2026-01-31T17:59:59Z" },
        { payment: true, amount: 10, at: "2026-01-31T18:00:00Z" },
      ],
    },
  ];
  const [row] = summarize(invoices, r, false);
  assert.deepEqual([row.opening, row.paid, row.closing], [1000, 1000, 0]);
  assert.equal(summarize(invoices, r, true).length, 0);
  assert.deepEqual(
    feeGroups(
      ["monthly", "exam", "canteen_arrears", "admission", "other"].map(
        (fee_code, i) => ({ fee_code, balance: i + 1 }),
      ),
    ).map((g) => g.total),
    [300, 100, 200, 900],
  );
});

test("short codes support both digit sets", () => {
  const rows = [
    indexStudent({ student_name: "Sample", roll: 12, student_code: "ST-0001" }),
  ];
  for (const q of ["ST-0001", "st-০০০১", "0001"])
    assert.equal(suggestions(rows, q)[0].roll, 12);
});
