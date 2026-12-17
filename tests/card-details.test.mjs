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
