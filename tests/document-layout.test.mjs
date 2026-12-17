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
