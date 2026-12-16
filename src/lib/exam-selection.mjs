export function examSelection(options, params) {
  const configured = new Set(options.pairs.map((pair) => pair.exam_id));
  const exams = options.marksEntry
    ? options.exams
    : options.exams.filter((e) => configured.has(e.id));
  const exam =
    exams.find((e) => e.id === params.exam) ??
    (!params.exam && exams.length === 1 ? exams[0] : null);
  const classes = classesFor(options, exam?.id);
  const klass =
    classes.find((c) => c.id === params.class) ??
    (!options.marksEntry && !params.class && classes.length === 1
      ? classes[0]
      : null);
  return { exams, exam, klass };
}
export function classesFor(options, id) {
  if (!id) return [];
  if (options.marksEntry) return options.classes;
  const ids = new Set(
    options.pairs.filter((p) => p.exam_id === id).map((p) => p.class_id),
  );
  return options.classes.filter((c) => ids.has(c.id));
}

const defaults = [
  ["১ম সাময়িক পরীক্ষা", "First Terminal"],
  ["২য় সাময়িক পরীক্ষা", "Second Terminal"],
  ["৩য় সাময়িক পরীক্ষা", "Third Terminal"],
  ["বার্ষিক পরীক্ষা", "Annual Examination"],
];
export function termIndex(name) {
  const normalized = (name || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+[০-৯0-9]{4}$/u, "");
  return defaults.findIndex((pair) =>
    pair.some((v) => v.normalize("NFC").toLowerCase() === normalized),
  );
}
export function examName(name, pick) {
  const index = termIndex(name);
  return index < 0 ? name : pick(...defaults[index]);
}
export function orderedExams(exams) {
  return [...exams].sort((a, b) => {
    const year = (b.academic_years?.name || "").localeCompare(
      a.academic_years?.name || "",
      "bn",
      { numeric: true },
    );
    return (
      year ||
      (termIndex(a.name) < 0 ? 4 : termIndex(a.name)) -
        (termIndex(b.name) < 0 ? 4 : termIndex(b.name))
    );
  });
}
