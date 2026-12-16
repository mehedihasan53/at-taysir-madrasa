"use client";
import { useRef, useState } from "react";
import StudentSearch from "./StudentSearch";
import { useLocale } from "./Locale";
import { decimal } from "@/lib/result-policy.mjs";

export default function StudentMarks({
  data,
  cells,
  update,
  save,
  busy,
  dirty,
  revert,
  issues,
  message,
  bad,
}) {
  const { pick: p, t } = useLocale();
  const [index, setIndex] = useState(0);
  const inputs = useRef([]);
  const row = data.roster[index];
  const frozen = dirty || busy;
  const finished = data.roster.filter((r) =>
    data.subjects.every((s) => {
      const c = cells[r.enrollment_id + ":" + s.id];
      return (
        c && (c.absent || decimal(c.score, Number(s.maximum_marks)) !== null)
      );
    }),
  ).length;
  const next = index + 1 < data.roster.length;
  const entries = data.subjects.map((s) => {
    const key = row.enrollment_id + ":" + s.id;
    const cell = cells[key] || { score: "", absent: false };
    return {
      s,
      cell,
      key,
      invalid: issues.includes(key),
      filled:
        cell.absent || decimal(cell.score, Number(s.maximum_marks)) !== null,
    };
  });
  const complete = entries.filter((e) => e.filled).length;
  function choose(i, focus = false) {
    if (i < 0 || i >= data.roster.length) return;
    setIndex(i);
    if (focus)
      requestAnimationFrame(() => {
        const el = inputs.current.find((e) => e && !e.disabled);
        el?.focus();
        el?.select();
      });
  }
  async function commit(advance) {
    if ((await save()) && advance && next) choose(index + 1, true);
  }
  return (
    <>
      <div className="entry-tools">
        <label className="marks-subject-label">
          {p("শিক্ষার্থী", "Student")}
          <select
            value={index}
            disabled={frozen}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {data.roster.map((r, i) => (
              <option key={r.enrollment_id} value={i}>
                {r.roll} · {r.student_name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="student-lookup" disabled={frozen}>
          <StudentSearch
            key={index}
            students={data.roster}
            onSelect={(r) =>
              choose(
                data.roster.findIndex((x) => x.student_code === r.student_code),
                true,
              )
            }
          />
        </fieldset>
      </div>
      <div className="entry-info">
        <span>
          {p("রোল", "Roll")} {row.roll} · {row.student_code}
        </span>
        <strong>
          {p("বিষয়", "Subjects")} {complete}/{entries.length}
        </strong>
        <span>
          {p("সম্পূর্ণ", "Complete")} {finished}/{data.roster.length}
        </span>
      </div>
      <progress
        aria-label={p("বিষয় পূরণ", "Subjects entered")}
        value={complete}
        max={entries.length}
      />
      <table className="dash-table student-marks">
        <thead>
          <tr>
            <th>{p("বিষয়", "Subject")}</th>
            <th>{p("প্রাপ্ত / পূর্ণমান", "Score / Full")}</th>
            <th>{p("অনুপস্থিত", "Absent")}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ s, key, cell, invalid }, i) => (
            <tr key={key}>
              <th scope="row">
                {t(s.name)}
                {invalid && (
                  <small role="alert">
                    {p("০ থেকে", "0 to")} {Number(s.maximum_marks)}
                  </small>
                )}
              </th>
              <td>
                <label>
                  <input
                    ref={(el) => {
                      inputs.current[i] = el;
                    }}
                    type="text"
                    className="result-score"
                    inputMode="decimal"
                    aria-label={
                      row.student_name +
                      " · " +
                      t(s.name) +
                      " / " +
                      Number(s.maximum_marks)
                    }
                    aria-invalid={invalid || undefined}
                    placeholder="—"
                    value={cell.absent ? "" : cell.score}
                    disabled={busy || cell.absent}
                    onChange={(e) =>
                      update(row, { score: e.target.value }, s.id)
                    }
                    onKeyDown={(e) => {
                      if (
                        !["Enter", "ArrowDown", "ArrowUp"].includes(e.key) ||
                        e.nativeEvent.isComposing
                      )
                        return;
                      e.preventDefault();
                      const step = e.key === "ArrowUp" ? -1 : 1;
                      for (
                        let j = i + step;
                        j >= 0 && j < entries.length;
                        j += step
                      ) {
                        const el = inputs.current[j];
                        if (el && !el.disabled) {
                          el.focus();
                          el.select();
                          break;
                        }
                      }
                    }}
                  />{" "}
                  / {Number(s.maximum_marks)}
                </label>
              </td>
              <td>
                <label className="marks-absent">
                  <input
                    type="checkbox"
                    aria-label={t(s.name) + " · " + p("অনুপস্থিত", "Absent")}
                    checked={cell.absent}
                    disabled={busy}
                    onChange={(e) =>
                      update(row, { absent: e.target.checked }, s.id)
                    }
                  />
                </label>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {message && (
        <span
          role={bad ? "alert" : "status"}
          className={bad ? "dash-alert" : "dash-muted"}
        >
          {t(message)}
        </span>
      )}
      <div className="marks-save student-save">
        {dirty && (
          <button
            className="dash-button"
            type="button"
            disabled={busy}
            onClick={revert}
          >
            {p("বাতিল", "Undo")}
          </button>
        )}
        {!dirty && (
          <a
            className="dash-button"
            href={
              "/dashboard/results/database?exam=" +
              data.exam.id +
              "&class=" +
              data.klass.id
            }
          >
            {p("ফলাফল", "Results")}
          </a>
        )}
        <button
          type="button"
          className={"dash-button" + (!next ? " primary" : "")}
          disabled={!dirty || busy || issues.length > 0}
          onClick={() => commit(false)}
        >
          {busy ? p("সংরক্ষণ হচ্ছে…", "Saving…") : p("সংরক্ষণ", "Save")}
        </button>
        {next && (
          <button
            type="button"
            className="dash-button primary"
            disabled={busy || issues.length > 0}
            onClick={() => (dirty ? commit(true) : choose(index + 1, true))}
          >
            {dirty ? p("সংরক্ষণ ও পরবর্তী", "Save & next") : p("পরবর্তী", "Next")}
          </button>
        )}
      </div>
    </>
  );
}
