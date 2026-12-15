"use client";
import { useState } from "react";
import { useLocale, B } from "./Locale";
export default function ResultFilter({ options, exam, classId, path }) {
  const { t, pick } = useLocale();
  const init = options.exams.find((e) => e.id === exam);
  const years = new Map(
    options.exams.map((e) => [e.academic_year_id, e.academic_years?.name]),
  );
  const [year, setYear] = useState(
    init?.academic_year_id || (years.size === 1 ? [...years.keys()][0] : ""),
  );
  const [chosen, setChosen] = useState(init?.id || ""),
    [klass, setKlass] = useState(classId || "");
  const classes = options.classes.filter((c) =>
    options.pairs.some((p) => p.exam_id === chosen && p.class_id === c.id),
  );
  return (
    <form method="get" action={path} className="dash-filter result-no-print">
      <label>
        <B bn="১. শিক্ষাবর্ষ" en="1. Academic year" />
        <select
          required
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setChosen("");
            setKlass("");
          }}
        >
          <option value="">—</option>
          {[...years].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <B bn="২. পরীক্ষা" en="2. Exam" />
        <select
          name="exam"
          required
          disabled={!year}
          value={chosen}
          onChange={(e) => {
            setChosen(e.target.value);
            setKlass("");
          }}
        >
          <option value="">—</option>
          {options.exams
            .filter((e) => e.academic_year_id === year)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ·{" "}
                {pick(e.status === "active" ? "সক্রিয়" : "প্রকাশিত", e.status)}
              </option>
            ))}
        </select>
      </label>
      <label>
        <B bn="৩. ক্লাস" en="3. Class" />
        <select
          name="class"
          required
          value={klass}
          disabled={!chosen}
          onChange={(e) => setKlass(e.target.value)}
        >
          <option value="">—</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {t(c.name)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="dash-button primary"
        disabled={!classes.some((c) => c.id === klass)}
      >
        <B bn="দেখুন" en="View" />
      </button>
    </form>
  );
}
