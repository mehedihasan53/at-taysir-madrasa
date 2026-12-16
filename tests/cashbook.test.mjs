import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { workbook } from "../src/lib/finance-xlsx.mjs";
import { validateFinance } from "../src/lib/finance-policy.mjs";
import { reportPeriod, cashRows } from "../src/lib/cashbook.mjs";
const id = "ad79b26d-7e11-4117-a761-73150eab0e66";
test("salary and fund validation", () => {
  const pay = {
    amount: "৫০.২৫",
    request_id: id,
    method: "cash",
    salary: id,
    expected_due: "90",
  };
  const check = (action, data) => validateFinance({ action, data })?.data;
  assert.equal(check("salary_payment", pay).amount, "50.25");
  assert.ok(!check("salary_payment", { ...pay, expected_due: "" }));
  assert.ok(!check("salary", { teacher: id, amount: 12, month: "2026-13" }));
  assert.equal(
    check("salary", { teacher: id, amount: 12, month: "২০২৬-০৫" }).month,
    "2026-05",
  );
  assert.ok(
    !check("fund", {
      ...pay,
      kind: "income",
      fund: " ",
      category: "Donation",
      description: "Test",
    }),
  );
  assert.equal(
    check("fund", {
      ...pay,
      kind: "income",
      fund: " Aid ",
      category: "Donation",
      description: "Test",
    }).fund,
    "Aid",
  );
});
test("report periods and numeric spreadsheet cells with literal user text", () => {
  const today = "2026-12-16";
  assert.deepEqual(
    ["day", "month", "year"].map((k) => reportPeriod(today, k).from),
    [today, "2026-12-01", "2026-01-01"],
  );
  const rows = cashRows(
    {
      opening: 40,
      totalIncome: 19.5,
      expense: 10,
      net: 9.5,
      closing: 49.5,
      details: [],
      funds: [],
    },
    (_, en) => en,
    "en",
  );
  const xml = strFromU8(
    unzipSync(workbook([...rows, ["=2+2 & <test>"]]))[
      "xl/worksheets/sheet1.xml"
    ],
  );
  assert.match(xml, /<v>49.5<\/v>/);
  assert.match(xml, /=2\+2 &amp; &lt;test&gt;/);
  assert.ok(!xml.includes("<f>"));
});
