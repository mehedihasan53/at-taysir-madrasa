import { test } from "node:test";
import assert from "node:assert/strict";
import { grid, artwork, sheet } from "../src/lib/document-layout.mjs";
for (const admit of [false, true]) {
  test((admit ? "Admit" : "ID") + " sheets fit A4 with no overlap", () => {
    const { capacity, w, h, slot } = grid(admit);
    assert.equal(capacity, admit ? 3 : 8);
    const slots = [];
    for (let i = 0; i < capacity; i++) {
      const [x, y] = slot(i);
      assert.ok(
        x > 30 &&
          y > 30 &&
          x + w < sheet.width - 30 &&
          y + h < sheet.height - 30,
      );
      for (const [a, b] of slots)
        assert.ok(Math.abs(a - x) >= w || Math.abs(b - y) >= h);
      slots.push([x, y]);
    }
    assert.deepEqual(slot(capacity), slot(0));
  });
  test("card identity, photo and exam fields " + admit, () => {
    for (const lang of ["bn", "en"])
      for (const photo of [true, false]) {
        const items = artwork(
          {
            admit,
            lang,
            year: "2026",
            klass: "Nursery",
            exam: "Annual Examination",
          },
          { name: "শিক্ষার্থী", code: "ST-0001", roll: 12, photo },
        );
        const values = items
          .map((i) => i.value)
          .filter(Boolean)
          .join(" ");
        for (const needle of [
          "ST-0001",
          "শিক্ষার্থী",
          "Nursery",
          lang === "bn" ? "১২" : "12",
          lang === "bn" ? "২০২৬" : "2026",
        ])
          assert.ok(values.includes(needle));
        assert.equal(values.includes("Annual Examination"), admit);
        assert.equal(
          items.some((i) => i.source === "photo"),
          photo,
        );
        assert.ok(items.some((i) => i.source === "logo"));
        assert.equal(
          values.includes(
            lang === "bn" ? "অনুমোদিত স্বাক্ষর" : "Authorized signature",
          ),
          admit,
        );
      }
  });
}

import { placements } from "../src/lib/document-layout.mjs";
test("long edge duplex keeps sparse and multi-sheet slots aligned", () => {
  for (const count of [1, 2, 3, 7, 8, 9, 17, 200]) {
    const plans = Array.from(placements(count, false, true));
    assert.equal(
      plans.filter((p) => p.newPage).length,
      2 * Math.ceil(count / 8),
    );
    const front = plans.filter((p) => !p.back),
      back = plans.filter((p) => p.back);
    assert.equal(front.length, count);
    for (const f of front) {
      const b = back[f.i];
      assert.equal(f.top, b.top);
      assert.ok(Math.abs(f.left + b.left + 324 - sheet.width) < 0.001);
    }
  }
  assert.equal([...placements(9, true, true)].length, 9);
  assert.equal([...placements(9, false, false)].length, 9);
});
test("private details only appear on ID back; unknown blood group omitted", () => {
  const s = {
    code: "ST-0001",
    father: "FatherTest",
    mother: "MotherTest",
    guardian: "+880000",
    address: "AddressTest",
    name: "Name",
    roll: 1,
  };
  const o = {
    lang: "en",
    year: "2026",
    expiry: "2027-01-31",
    institution: { address: "Campus", head: "12345" },
  };
  const values = (opts, row) =>
    artwork(opts, row)
      .map((i) => i.value)
      .join(" ");
  const reverse = values({ ...o, back: true }, s);
  for (const v of [
    "FatherTest",
    "MotherTest",
    "+880000",
    "AddressTest",
    "31/01/2027",
    "Campus",
    "12345",
  ]) {
    assert.ok(reverse.includes(v));
    assert.ok(!values(o, s).includes(v));
  }
  assert.ok(!reverse.includes("Blood"));
  assert.ok(values({ ...o, back: true }, { ...s, blood: "B+" }).includes("B+"));
  assert.ok(
    !values({ ...o, admit: true, back: true }, s).includes("FatherTest"),
  );
});
