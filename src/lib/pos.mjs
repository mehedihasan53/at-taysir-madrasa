import { studentMatches, studentCodeForSearch, asciiDigits, isUuid } from "./student-policy.mjs";
import { money, methods } from "./finance-policy.mjs";

const groups = {
  k: "কখ",
  g: "গঘ",
  n: "ঙঞণনংঁ",
  c: "চছ",
  j: "জঝয",
  t: "টঠতথৎ",
  d: "ডঢদধ",
  p: "প",
  f: "ফ",
  b: "বভ",
  m: "ম",
  r: "রড়ঢ়",
  l: "ল",
  s: "শষস",
  h: "হ",
  y: "য়",
  a: "অআএঐইঈউঊওঔ",
};
const latin = Object.fromEntries(
  Object.entries(groups).flatMap(([key, letters]) =>
    Array.from(letters, (c) => [c, key]),
  ),
);
function normalize(v) {
  return asciiDigits(v)
    .toLowerCase()
    .normalize("NFC")
    .replace(/ড়|ঢ়/g, "র")
    .replace(/য়/g, "য়")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}
function sound(word) {
  return Array.from(word, (c) => latin[c] ?? c)
    .join("")
    .replace(/ch/g, "c")
    .replace(/sh/g, "s")
    .replace(/([kgjtdb])h/g, "$1")
    .replace(/[z]/g, "j")
    .replace(/q/g, "k")
    .replace(/v/g, "b")
    .replace(/^[aeiou]/, "a")
    .replace(/(?!^)[aeiou]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/(.)\1+/g, "$1");
}
function near(a, b) {
  if (
    a.length < 3 ||
    b.length < 3 ||
    a[0] !== b[0] ||
    Math.abs(a.length - b.length) > 1
  )
    return false;
  if (a.length > b.length) return near(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + Number(a.length === b.length)) === b.slice(i + 1);
}
export function indexStudent(s) {
  const name = normalize(s.student_name),
    code = normalize(s.student_code).replaceAll(" ", "");
  return {
    s,
    name,
    code,
    words: name.split(" ").map(sound),
    roll: asciiDigits(s.roll),
  };
}
export function suggestions(index, input) {
  const q = normalize(input),
    key = q.replaceAll(" ", "");
  if (!q) return [];
  const exact = studentCodeForSearch(input)?.toLowerCase().replace("-", "");
  const parts = q.split(" ").map(sound);
  function rank({ name, code, words, roll }) {
    if (exact === code) return -1;
    if (key === code || name === q) return 0;
    if (roll === key) return 1;
    if (name.startsWith(q) || code.startsWith(key)) return 2;
    if (name.includes(q) || roll.startsWith(key) || code.includes(key))
      return 3;
    if (/\d/.test(q) || parts.some((p) => !p)) return 99;
    if (parts.every((p) => words.includes(p))) return 4;
    if (parts.every((p) => words.some((w) => w.startsWith(p)))) return 5;
    if (parts.every((p) => words.some((w) => w.includes(p) || near(w, p))))
      return 6;
    return 99;
  }
  return index
    .map((entry) => ({ s: entry.s, r: rank(entry) }))
    .filter((x) => x.r < 99)
    .sort((a, b) => a.r - b.r || a.s.roll - b.s.roll)
    .slice(0, 10)
    .map((x) => x.s);
}
export const cents = (v) => Number(money(v)?.replace(".", "") || 0);
export const bill = (lines) =>
  lines.reduce((sum, l) => sum + cents(l.price) * l.qty, 0);
export function validRequest(action, d) {
  const label = (s, max) =>
    typeof s === "string" &&
    s.trim() &&
    s.length <= max &&
    !/[\x00-\x1F]/.test(s);
  if (!d) return false;
  if (action === "product")
    return (
      (!d.id || (isUuid(d.id) && Number.isInteger(d.revision))) &&
      label(d.name, 60) &&
      (!d.english || label(d.english, 60)) &&
      label(d.category, 40) &&
      !!money(d.price) &&
      typeof d.active === "boolean"
    );
  return (
    action === "sale" &&
    [d.student_id, d.enrollment_id, d.request_id].every(isUuid) &&
    Array.isArray(d.lines) &&
    d.lines.length > 0 &&
    d.lines.length <= 40 &&
    d.lines.every(
      (l) =>
        l &&
        Number.isInteger(l.qty) &&
        l.qty >= 1 &&
        l.qty <= 999 &&
        money(l.price) &&
        (l.id
          ? isUuid(l.id) && Number.isInteger(l.revision)
          : label(l.name, 60)),
    ) &&
    !!money(d.total) &&
    bill(d.lines) === cents(d.total) &&
    (d.paid === "0" ||
      (!!money(d.paid) &&
        cents(d.paid) <= cents(d.total) &&
        methods.includes(d.method))) &&
    (!d.reference || label(d.reference, 120))
  );
}

export function productMatches(items, input) {
  const q = normalize(input),
    key = sound(q);
  if (!q) return [];
  return items
    .filter((i) => i.active)
    .map((item) => {
      const labels = [item.name, item.english].filter(Boolean).map(normalize);
      const score = labels.some((v) => v === q)
        ? 0
        : labels.some((v) => v.startsWith(q))
          ? 1
          : labels.some((v) => v.includes(q))
            ? 2
            : key &&
                labels.some((v) =>
                  v.split(" ").some((w) => sound(w).startsWith(key)),
                )
              ? 3
              : 4;
      return { item, score };
    })
    .filter((r) => r.score < 4)
    .sort((a, b) => a.score - b.score)
    .slice(0, 8)
    .map((r) => r.item);
}

// Keep the table in sync with phonetic suggestions while typing. Once a
// suggestion is selected its full ST code uniquely identifies the row.
export function rosterMatches(row,value){
 if(studentMatches(row,value))return true;
 const q=asciiDigits(value).trim();
 if(/^\d+$/.test(q))return Number(row.roll)===Number(q);
 if(studentCodeForSearch(q))return false;
 const entry=indexStudent({student_name:row.student_name??row.name,student_code:row.student_code??row.student_id,roll:row.roll});
 return suggestions([entry],q).length>0;
}
