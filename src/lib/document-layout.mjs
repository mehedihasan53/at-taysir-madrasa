// CSS pixels at 96 dpi. PDF output uses 72 pt/in.
export const sheet = { width: (210 * 96) / 25.4, height: (297 * 96) / 25.4 };
export function grid(admit) {
  const [w, h, cols, rows, gap] = admit
    ? [700, 326, 1, 3, 22]
    : [324, 204, 2, 4, 18];
  const left = (sheet.width - cols * w - (cols - 1) * gap) / 2;
  const top = (sheet.height - rows * h - (rows - 1) * gap) / 2;
  return {
    w,
    h,
    capacity: cols * rows,
    slot(i) {
      return [
        left + (i % cols) * (w + gap),
        top + Math.floor((i % (cols * rows)) / cols) * (h + gap),
      ];
    },
  };
}
// Portrait A4, flip on long edge. Keep empty positions on incomplete sheets.
export function* placements(count, admit, duplex) {
  const { slot, capacity, w } = grid(admit);
  for (let start = 0; start < count; start += capacity) {
    for (const back of !admit && duplex ? [false, true] : [false]) {
      for (let i = start; i < Math.min(count, start + capacity); i++) {
        const [left, top] = slot(i);
        yield {
          i,
          back,
          newPage: i === start,
          left: back ? sheet.width - left - w : left,
          top,
        };
      }
    }
  }
}
function lines(value) {
  const str = value?.trim().replace(/\s+/g, " ") || "—";
  const parts = Array.from(
    new Intl.Segmenter("bn").segment(str),
    (v) => v.segment,
  );
  if (parts.length <= 30) return [str];
  const mid = Math.ceil(parts.length / 2);
  let split = mid;
  for (let i = 0; i <= 6; i++) {
    if (parts[mid + i] === " ") {
      split = mid + i;
      break;
    }
    if (parts[mid - i] === " ") {
      split = mid - i;
      break;
    }
  }
  return [
    parts.slice(0, split).join("").trim(),
    parts.slice(split).join("").trim(),
  ];
}
export function artwork(
  { admit, lang, year, exam, klass, back, expiry, institution },
  student,
) {
  const p = (bn, en) => (lang === "bn" ? bn : en);
  const digits = (n) =>
    lang === "bn"
      ? String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])
      : String(n);
  const green = "#084f40",
    gold = "#dcb969",
    ink = "#12372e",
    muted = "#416158",
    cream = "#fcf9ef",
    white = "#ffffff";
  const { w, h } = grid(admit),
    items = [];
  function box(x, y, width, height, fill) {
    items.push({ x, y, width, height, fill });
  }
  function text(x, y, width, size, value, fill = ink) {
    items.push({ x, y, width, size, value, fill });
  }
  function image(x, y, width, height, source) {
    items.push({ x, y, width, height, source });
  }
  function portrait(x, y, width, height) {
    box(x - 2, y - 2, width + 4, height + 4, gold);
    box(x, y, width, height, "#edf3ed");
    if (student.photo) image(x, y, width, height, "photo");
    else
      text(
        x + width * 0.29,
        y + height * 0.54,
        width * 0.6,
        width * 0.16,
        p("ছবি", "Photo"),
        muted,
      );
  }
  const school = p("আত্-তাইসির হিফজ মাদ্রাসা", "At-Taysir Hifz Madrasa");
  const roll = p("রোল", "Roll") + "  " + digits(student.roll);
  const group = p("শ্রেণি", "Class") + "  " + klass;
  box(0, 0, w, h, green);
  box(1, 1, w - 2, h - 2, cream);
  if (!admit && back) {
    box(0, 0, w, 33, green);
    box(0, 32, w, 2, gold);
    image(8, 3, 27, 27, "logo");
    text(41, 22, 187, 14, school, white);
    text(236, 22, 80, 14, student.code, gold);
    function field(y, label, value) {
      text(12, y, 82, 12, label, muted);
      text(99, y, 213, 13, value?.trim() || "—");
    }
    field(51, p("পিতা", "Father"), student.father);
    field(69, p("মাতা", "Mother"), student.mother);
    field(87, p("অভিভাবক", "Guardian tel."), digits(student.guardian || "—"));
    const [first, second] = lines(student.address);
    field(105, p("ঠিকানা", "Address"), first);
    if (second) text(99, 120, 213, 13, second);
    box(11, 128, 302, 1, gold);
    const date = expiry ? digits(expiry.split("-").reverse().join("/")) : "—";
    text(
      12,
      145,
      student.blood ? 172 : 300,
      13,
      p("মেয়াদ শেষ", "Valid until") + "  " + date,
      green,
    );
    if (student.blood)
      text(
        190,
        145,
        121,
        13,
        p("রক্তের গ্রুপ", "Blood") + "  " + student.blood,
        green,
      );
    field(
      163,
      p("প্রধান শিক্ষক", "Head teacher"),
      digits(institution?.head || "—"),
    );
    box(0, 174, w, 30, green);
    text(10, 194, 304, 12, institution?.address || "—", white);
    return items;
  }
  if (!admit) {
    box(0, 0, w, 50, green);
    box(0, 49, w, 2, gold);
    image(9, 5, 40, 40, "logo");
    text(56, 23, 260, 18, school, white);
    text(56, 40, 255, 12, p("শিক্ষার্থী পরিচয়পত্র", "STUDENT ID CARD"), gold);
    portrait(14, 66, 78, 94);
    text(106, 83, 205, 18, student.name);
    text(106, 107, 205, 17, student.code, green);
    text(106, 131, 205, 14, group);
    text(106, 152, 205, 14, roll);
    box(0, 174, w, 30, green);
    text(
      14,
      194,
      296,
      13,
      p("শিক্ষাবর্ষ", "Academic year") + "   " + digits(year),
      white,
    );
  } else {
    box(0, 0, w, 70, green);
    box(0, 69, w, 3, gold);
    image(20, 7, 56, 56, "logo");
    text(90, 32, 390, 25, school, white);
    text(90, 55, 390, 16, p("পরীক্ষার প্রবেশপত্র", "EXAM ADMIT CARD"), gold);
    text(494, 28, 180, 14, p("শিক্ষাবর্ষ", "Academic year"), white);
    text(494, 54, 180, 20, digits(year), white);
    portrait(554, 94, 118, 140);
    text(26, 113, 505, 23, exam, green);
    box(26, 128, 496, 1, gold);
    text(26, 161, 488, 23, student.name);
    text(
      26,
      196,
      490,
      18,
      p("শিক্ষার্থী আইডি", "Student ID") + "   " + student.code,
    );
    text(26, 229, 310, 18, group);
    text(352, 229, 178, 18, roll);
    for (const [x, label] of [
      [26, p("শ্রেণি শিক্ষকের স্বাক্ষর", "Class teacher signature")],
      [465, p("অনুমোদিত স্বাক্ষর", "Authorized signature")],
    ]) {
      box(x, 286, 207, 1, muted);
      text(x, 308, 210, 15, label, muted);
    }
  }
  return items;
}
