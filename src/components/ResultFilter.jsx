"use client";
import { useState } from "react";
import { useLocale } from "./Locale";
import { classesFor, orderedExams, examName } from "@/lib/exam-selection.mjs";

export default function ResultFilter({
  options,
  exam = "",
  classId = "",
  path,
  children,
}) {
  const { t, pick: p } = useLocale();
  const [chosen, setChosen] = useState(exam);
  const [klass, setKlass] = useState(classId);
  const classes = classesFor(options, chosen);
  const changed = chosen !== exam || klass !== classId;
  const marks = path === "/dashboard/marks";
  function loadMarks(id, c) {
    if (marks && id && c && (id !== exam || c !== classId))
      window.location.assign(
        path + "?" + new URLSearchParams({ exam: id, class: c }),
      );
  }
  if (children && options.exams.length === 1 && classes.length === 1 && klass)
    return (
      <>
        <p className="exam-context">
          {examName(options.exams[0].name, p)} ·{" "}
          {options.exams[0].academic_years?.name} · {t(classes[0].name)}
        </p>
        {children}
      </>
    );
  if (!options.exams.length)
    return (
      <p className="dash-panel">
        {marks
          ? p("এখন কোনো পরীক্ষা চালু নেই।", "No exams are open for marks.")
          : p("এখনও কোনো পরীক্ষা নেই।", "No exams available.")}
      </p>
    );
  return (
    <>
      <form
        className="dash-filter exam-filter result-no-print"
        action={path}
        method="get"
      >
        <label>
          {p("পরীক্ষা", "Exam")}
          <select
            name="exam"
            required
            value={chosen}
            onChange={(e) => {
              const id = e.target.value;
              const list = classesFor(options, id);
              setChosen(id);
              setKlass(list.length === 1 ? list[0].id : "");
              if (list.length === 1) loadMarks(id, list[0].id);
            }}
          >
            <option value="" disabled>
              {p("পরীক্ষা বাছুন", "Choose exam")}
            </option>
            {orderedExams(options.exams).map((e) => (
              <option key={e.id} value={e.id}>
                {examName(e.name, p)} · {e.academic_years?.name}
                {e.status === "published"
                  ? p(" · প্রকাশিত", " · Published")
                  : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          {p("ক্লাস", "Class")}
          <select
            name="class"
            required
            disabled={!chosen}
            value={klass}
            onChange={(e) => {
              setKlass(e.target.value);
              loadMarks(chosen, e.target.value);
            }}
          >
            <option value="" disabled>
              {p("ক্লাস বাছুন", "Choose class")}
            </option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {t(c.name)}
              </option>
            ))}
          </select>
        </label>
        {((!marks && !children) || (changed && children)) && (
          <div className="dash-actions">
            {!marks && (
              <button className="dash-button primary" disabled={!klass}>
                {p("ফলাফল দেখুন", "View results")}
              </button>
            )}
            {changed && children && (
              <button
                type="button"
                className="dash-button"
                onClick={() => {
                  setChosen(exam);
                  setKlass(classId);
                }}
              >
                {p("ফিরে যান", "Cancel")}
              </button>
            )}
          </div>
        )}
      </form>
      {children && <div hidden={changed}>{children}</div>}
    </>
  );
}
