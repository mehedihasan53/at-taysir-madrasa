export function examSelection(options, params) {
  const configured = new Set(options.pairs.map((pair) => pair.exam_id));
  const exams = options.exams.filter((e) => configured.has(e.id));
  const exam =
    exams.find((e) => e.id === params.exam) ??
    (!params.exam && exams.length === 1 ? exams[0] : null);
  const classes = classesFor(options, exam?.id);
  const klass =
    classes.find((c) => c.id === params.class) ??
    (!params.class && classes.length === 1 ? classes[0] : null);
  return { exams, exam, klass };
}
export function classesFor(options, id) {
  const ids = new Set(
    options.pairs.filter((p) => p.exam_id === id).map((p) => p.class_id),
  );
  return options.classes.filter((c) => ids.has(c.id));
}
