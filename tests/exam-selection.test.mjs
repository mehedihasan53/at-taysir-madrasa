import test from "node:test";
import assert from "node:assert/strict";
import { examSelection, classesFor } from "../src/lib/exam-selection.mjs";
const item = (id) => ({ id });
const options = {
  exams: ["first", "annual", "empty"].map(item),
  classes: ["one", "two", "three"].map(item),
  pairs: [
    { exam_id: "first", class_id: "two" },
    { exam_id: "first", class_id: "one" },
    { exam_id: "first", class_id: "one" },
    { exam_id: "annual", class_id: "three" },
  ],
};
test("exam selection only offers configured classes once, in class order", () => {
  assert.deepEqual(classesFor(options, "first"), [item("one"), item("two")]);
  assert.deepEqual(examSelection(options, {}).exams, [
    item("first"),
    item("annual"),
  ]);
  assert.equal(examSelection(options, {}).exam, null);
  assert.equal(examSelection(options, { exam: "first" }).klass, null);
});
test("preselect only unambiguous options and respect explicit links", () => {
  const only = { ...options, exams: [item("annual")] };
  assert.deepEqual(examSelection(only, {}).klass, item("three"));
  assert.equal(examSelection(only, { exam: "wrong" }).exam, null);
  assert.equal(
    examSelection(options, { exam: "annual", class: "two" }).klass,
    null,
  );
  assert.deepEqual(
    examSelection(options, { exam: "first", class: "two" }).klass,
    item("two"),
  );
});

import { orderedExams, examName } from "../src/lib/exam-selection.mjs";
test("default exams retain IDs and display in term order in either language", () => {
  const terms = [
    "বার্ষিক পরীক্ষা",
    "৩য় সাময়িক পরীক্ষা ২০২৬",
    "২য় সাময়িক পরীক্ষা",
    "১ম সাময়িক পরীক্ষা",
  ];
  const list = terms.map((name, id) => ({
    id,
    name,
    academic_years: { name: "2026" },
  }));
  assert.deepEqual(
    orderedExams(list).map((x) => x.id),
    [3, 2, 1, 0],
  );
  assert.deepEqual(
    orderedExams(list).map((x) => examName(x.name, (_, en) => en)),
    [
      "First Terminal",
      "Second Terminal",
      "Third Terminal",
      "Annual Examination",
    ],
  );
  assert.equal(
    examName("Unit Test", (bn) => bn),
    "Unit Test",
  );
});
