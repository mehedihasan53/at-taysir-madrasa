import test from "node:test";
import assert from "node:assert/strict";
import {
  institutionMobile,
  enrollmentChanged,
  bloodGroups,
  validateStudent,
} from "../src/lib/student-policy.mjs";
const student = {
  name: "Test",
  father: "Father",
  mother: "Mother",
  guardian_phone: "01700000000",
  address: "Test",
  birth_date: "2016-01-01",
  admission_date: "2025-01-01",
  status: "active",
};
test("optional blood group supports all eight types and explicit removal", () => {
  assert.equal(bloodGroups.length, 8);
  for (const g of bloodGroups)
    assert.equal(
      validateStudent({ ...student, blood_group: g }).blood_group,
      g,
    );
  assert.equal(
    validateStudent({ ...student, blood_group: "" }).blood_group,
    null,
  );
  assert.ok(!Object.hasOwn(validateStudent(student), "blood_group"));
  for (const bad of ["A", "AB++", "O", [], false])
    assert.equal(validateStudent({ ...student, blood_group: bad }), null);
});
test("institution contact accepts Bengali and international BD numbers or explicit clearing", () => {
  for (const n of [
    "০১৭০০০০০০০০",
    "01700-000000",
    "+8801700000000",
    "8801700000000",
  ])
    assert.equal(institutionMobile(n), "+8801700000000");
  assert.equal(institutionMobile("  "), null);
  for (const bad of [null, undefined, "01100000000", "017", "+12345678900", []])
    assert.equal(institutionMobile(bad), undefined);
});

test("blood group edits do not resubmit unchanged class and roll", () => {
  const current = { class_id: "first", roll: 12 };
  for (const roll of ["12", "১২"])
    assert.equal(
      enrollmentChanged(current, { class_id: "first", roll }),
      false,
    );
  assert.ok(enrollmentChanged(current, { class_id: "second", roll: "12" }));
  assert.ok(enrollmentChanged(current, { class_id: "first", roll: "13" }));
  assert.ok(enrollmentChanged(null, {}));
});

test("pasted mobile numbers tolerate directional formatting without clearing invalid input", () => {
  assert.equal(
    institutionMobile("\u200e+880 1700\u2011000000"),
    "+8801700000000",
  );
  assert.equal(institutionMobile("\u200b"), undefined);
  assert.equal(institutionMobile("01700000000abc"), undefined);
});

import { saveRequest } from "../src/lib/save-request.mjs";
test("save survives navigation and never retries an uncertain write", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Disconnected");
  });
  const warn = t.mock.method(console, "warn", () => {});
  await assert.rejects(
    saveRequest("/api/institution-settings", "POST", { mobile: "01700000000" }),
  );
  assert.equal(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments[1].keepalive, true);
  assert.ok(
    !JSON.stringify(warn.mock.calls[0].arguments).includes("01700000000"),
  );
});
