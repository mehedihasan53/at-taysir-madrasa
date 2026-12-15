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
