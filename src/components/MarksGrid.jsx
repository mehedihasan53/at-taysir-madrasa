"use client";
import StudentMarks from "./StudentMarks";
import StudentSearch from "./StudentSearch";
import { rosterMatches as studentMatches } from "@/lib/pos.mjs";

import { useState, useEffect, useRef } from "react";
import { B, useLocale } from "./Locale";
import { decimal } from "@/lib/result-policy.mjs";
export default function MarksGrid({ data }) {
  const { pick, t } = useLocale(),
    [subject, setSubject] = useState(data.subjects[0]?.id || ""),
    [cells, setCells] = useState(() =>
      Object.fromEntries(
        data.marks.map((m) => [
          m.enrollment_id + ":" + m.exam_subject_id,
          { score: m.absent ? "" : String(Number(m.score)), absent: m.absent },
        ]),
      ),
    ),
    [saved, setSaved] = useState(cells),
    [revision, setRevision] = useState(data.exam.revision),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [bad, setBad] = useState(false);
  const [searchVersion, resetSearch] = useState(0);
  const [query, setQuery] = useState("");
  const matches = (r) => studentMatches(r, query);
  const [bulk, setBulk] = useState(false);
  const refs = useRef([]),
    locked = data.exam.status !== "active",
    s = data.subjects.find((x) => x.id === subject);
  const key = (r) => r.enrollment_id + ":" + subject;
  const value = (r) => cells[key(r)] || { score: "", absent: false };
  function update(r, p, id = subject) {
    setMessage("");
    setBad(false);
    const k = r.enrollment_id + ":" + id;
    setCells((old) => ({
      ...old,
      [k]: { ...(old[k] || { score: "", absent: false }), ...p },
    }));
  }
  const dirtyKeys = Object.keys(cells).filter((k) => {
      const previous = saved[k] || { score: "", absent: false };
      return (
        cells[k].absent !== previous.absent ||
        (!cells[k].absent && cells[k].score !== previous.score)
      );
    }),
    issues = dirtyKeys.filter((k) => {
      const c = cells[k],
        sub = data.subjects.find((x) => x.id === k.split(":")[1]);
      return !c.absent && decimal(c.score, Number(sub.maximum_marks)) === null;
    });
  const entered = data.roster.filter((r) => {
    const c = value(r);
    return c.absent || decimal(c.score, Number(s.maximum_marks)) !== null;
  }).length;
  useEffect(() => {
    if (!dirtyKeys.length) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyKeys.length]);
  function focusNext(i, step = 1) {
    for (let j = i + step; j >= 0 && j < data.roster.length; j += step) {
      if (refs.current[j] && !refs.current[j].disabled) {
        refs.current[j].focus();
        refs.current[j].select();
        break;
      }
    }
  }
  async function save() {
    if (busy || locked || issues.length || !dirtyKeys.length) return;
    setBusy(true);
    setMessage("");
    setBad(false);
    try {
      const changed = dirtyKeys.map((k) => {
        const [enrollment_id, exam_subject_id] = k.split(":"),
          c = cells[k];
        return {
          enrollment_id,
          exam_subject_id,
          score: c.absent ? null : decimal(c.score),
          absent: c.absent,
        };
      });
      const r = await fetch("/api/results/marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_id: data.exam.id,
          class_id: data.klass.id,
          revision,
          cells: changed,
        }),
      });
      const b = await r.json();
      if (!r.ok) throw Error(b.error);
      setRevision(b.revision);
      const committed = Object.fromEntries(
        Object.entries(cells).map(([key, c]) => [
          key,
          c.absent ? { absent: true, score: "" } : c,
        ]),
      );
      setCells(committed);
      setSaved(committed);
      const code = bulk
        ? ""
        : data.roster.find((r) => r.enrollment_id === changed[0].enrollment_id)
            ?.student_code;
      setMessage(
        (code ? code + " · " : "") + pick("নম্বর সংরক্ষিত হয়েছে", "Marks saved"),
      );
      return true;
    } catch (e) {
      setBad(true);
      setMessage(e.message || "Server unavailable.");
    } finally {
      setBusy(false);
    }
  }

  const nextMissing = () => {
    const i = data.roster.findIndex(
      (r) =>
        matches(r) &&
        !value(r).absent &&
        decimal(value(r).score, Number(s.maximum_marks)) === null,
    );
    if (i >= 0) focusNext(i - 1);
  };
  const visible = data.roster.some(matches);
  return (
    <section className="dash-panel result-module marks-entry">
      <div
        className="marks-mode"
        role="group"
        aria-label={pick("এন্ট্রির ধরন", "Entry mode")}
      >
        {[false, true].map((mode) => (
          <button
            type="button"
            key={String(mode)}
            aria-pressed={bulk === mode}
            disabled={busy || !!dirtyKeys.length}
            onClick={() => {
              if (mode === bulk) return;
              setBulk(mode);
              setQuery("");
              setMessage("");
            }}
          >
            {mode
              ? pick("বিষয়ভিত্তিক", "By subject")
              : pick("শিক্ষার্থীভিত্তিক", "By student")}
          </button>
        ))}
      </div>
      {!bulk ? (
        <StudentMarks
          {...{ data, cells, update, save, busy, issues, message, bad }}
          revert={() => {
            if (
              window.confirm(
                pick("অসংরক্ষিত নম্বর বাতিল করবেন?", "Discard unsaved marks?"),
              )
            ) {
              setCells(saved);
              setMessage("");
              setBad(false);
            }
          }}
          dirty={!!dirtyKeys.length}
        />
      ) : (
        <>
          <div className="entry-tools">
            <label className="marks-subject-label">
              {pick("বিষয়", "Subject")}
              <select
                value={subject}
                disabled={busy}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setMessage("");
                }}
              >
                {data.subjects.map((x) => (
                  <option key={x.id} value={x.id}>
                    {t(x.name)}
                    {issues.some((k) => k.endsWith(":" + x.id)) ? " (!)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <StudentSearch
              key={searchVersion}
              students={data.roster}
              onChange={setQuery}
            />
          </div>
          <div className="entry-info">
            <span>
              {pick("পূর্ণমান", "Full")} {Number(s.maximum_marks)} ·{" "}
              {pick("পাস", "Pass")} {Number(s.pass_marks)}
            </span>
            <strong>
              {pick("এন্ট্রি", "Entered")} {entered}/{data.roster.length}
            </strong>
            {entered < data.roster.length && !query && (
              <button
                type="button"
                className="dash-button"
                disabled={busy || locked}
                onClick={nextMissing}
              >
                {pick("প্রথম ফাঁকা ঘর", "First missing")}
              </button>
            )}
          </div>
          <progress
            aria-label={pick("নম্বর এন্ট্রির অগ্রগতি", "Entry progress")}
            value={entered}
            max={data.roster.length}
          />
          <div
            className="result-scroll"
            tabIndex={0}
            role="region"
            aria-label={pick("শিক্ষার্থীদের নম্বর", "Student marks")}
          >
            <table className="dash-table marks-simple">
              <thead>
                <tr>
                  <th>
                    <B bn="রোল" en="Roll" />
                  </th>
                  <th>
                    <B bn="শিক্ষার্থী" en="Student" />
                  </th>
                  <th>
                    <B bn="প্রাপ্ত নম্বর" en="Score" />
                  </th>
                  <th>
                    <B bn="অনুপস্থিত" en="Absent" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.roster.map((r, i) => {
                  if (!matches(r)) return null;
                  const c = value(r),
                    invalid = issues.includes(key(r));
                  return (
                    <tr key={r.enrollment_id}>
                      <td>{r.roll}</td>
                      <td>
                        {r.student_name}
                        <small className="marks-id">{r.student_code}</small>
                        <small className="marks-id">
                          {invalid
                            ? pick("ভুল নম্বর", "Invalid")
                            : dirtyKeys.includes(key(r))
                              ? pick("অসংরক্ষিত", "Unsaved")
                              : c.absent || c.score !== ""
                                ? pick("সংরক্ষিত", "Saved")
                                : pick("অসম্পূর্ণ", "Missing")}
                        </small>
                      </td>
                      <td>
                        <input
                          ref={(el) => {
                            refs.current[i] = el;
                          }}
                          className="result-score"
                          aria-label={`${r.roll} ${r.student_name} ${s.name}`}
                          aria-invalid={invalid || undefined}
                          disabled={locked || busy || c.absent}
                          inputMode="decimal"
                          value={c.absent ? "" : c.score}
                          placeholder="—"
                          onChange={(e) => update(r, { score: e.target.value })}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" ||
                              e.key === "ArrowDown" ||
                              e.key === "ArrowUp"
                            ) {
                              e.preventDefault();
                              focusNext(i, e.key === "ArrowUp" ? -1 : 1);
                            }
                          }}
                        />
                      </td>
                      <td>
                        <label className="marks-absent">
                          <input
                            type="checkbox"
                            aria-label={`${r.roll} ${pick("অনুপস্থিত", "Absent")}`}
                            checked={c.absent}
                            disabled={locked || busy}
                            onChange={(e) =>
                              update(r, { absent: e.target.checked })
                            }
                          />
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!visible && (
            <p>{pick("কোনো শিক্ষার্থী মেলেনি", "No matching students")}</p>
          )}
          <div className="marks-save">
            {issues.length > 0 ? (
              <button
                type="button"
                className="dash-button"
                onClick={() => {
                  const [en, sub] = issues[0].split(":");
                  setSubject(sub);
                  resetSearch((n) => n + 1);
                  setQuery("");
                  requestAnimationFrame(() =>
                    refs.current[
                      data.roster.findIndex((r) => r.enrollment_id === en)
                    ]?.focus(),
                  );
                }}
              >
                {pick("ভুল নম্বর দেখুন", "Review invalid marks")} ({issues.length})
              </button>
            ) : message ? (
              <span
                role={bad ? "alert" : "status"}
                className={bad ? "dash-alert" : ""}
              >
                {t(message)}
              </span>
            ) : dirtyKeys.length ? (
              <span>
                {pick("অসংরক্ষিত", "Unsaved")} {dirtyKeys.length}
              </span>
            ) : null}
            {!locked && (
              <button
                type="button"
                className="dash-button primary"
                disabled={busy || !!issues.length || !dirtyKeys.length}
                onClick={save}
              >
                {busy
                  ? pick("সংরক্ষণ হচ্ছে…", "Saving…")
                  : pick("সংরক্ষণ", "Save")}
              </button>
            )}
            {!dirtyKeys.length && (
              <a
                className="dash-button"
                href={
                  "/dashboard/results/database?exam=" +
                  data.exam.id +
                  "&class=" +
                  data.klass.id
                }
              >
                {pick("ফলাফল দেখুন", "View results")}
              </a>
            )}
          </div>
        </>
      )}
    </section>
  );
}
