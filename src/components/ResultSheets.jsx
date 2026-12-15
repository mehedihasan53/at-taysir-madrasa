"use client";
import CorrectMark from "./CorrectMark";
import { useMemo, useState } from "react";
import { useLocale, B } from "./Locale";
import { academicReport } from "@/lib/academic-report.mjs";
import { rosterMatches } from "@/lib/pos.mjs";
import AcademicCard from "./AcademicCard";
import StudentSearch from "./StudentSearch";

export default function ResultSheets({ data, individual, manage }) {
  const { pick: p, t } = useLocale();
  const { exam, klass, originalRules } = individual || data;
  const report = useMemo(
    () => (individual ? { rows: [individual.row] } : academicReport(data)),
    [data, individual],
  );
  const [q, query] = useState(""),
    [selected, select] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const rows = report.rows.filter((r) => rosterMatches(r, q));
  const row = rows.find((r) => r.enrollment_id === selected) || rows[0];
  const base = { exam, klass, originalRules };
  async function download(mode) {
    const preview =
      mode === "print" ? window.open("about:blank", "_blank") : null;
    if (mode === "print" && !preview) {
      setError(true);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      await (
        await import("./AcademicExport")
      ).exportResults(
        base,
        ["class", "zip"].includes(mode) ? report.rows : [row],
        mode,
        preview,
      );
    } catch {
      preview?.close();
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const status = {
    draft: p("খসড়া", "Draft"),
    incomplete: p("অসম্পূর্ণ", "Incomplete"),
    ready: p("পর্যালোচনার জন্য প্রস্তুত", "Ready for review"),
    published: p("প্রকাশিত ও লক করা", "Published and locked"),
  };
  return (
    <section className="result-module dash-panel">
      {!individual && (
        <>
          <h2>
            {exam.name} · {t(klass.name)} · {status[report.status]}
          </h2>
          <p>
            {p("সম্পূর্ণ", "Complete")} {report.complete}/{report.rows.length} ·{" "}
            {p("উত্তীর্ণ", "Passed")} {report.passed} · {p("অনুত্তীর্ণ", "Failed")}{" "}
            {report.complete - report.passed}
          </p>
          <div className="marks-progress">
            {report.progress.map((s) => (
              <span key={s.id}>
                {s.name}{" "}
                <strong>
                  {s.entered}/{report.rows.length}
                </strong>
              </span>
            ))}
          </div>
          {exam.status === "active" && (
            <a
              className="dash-button"
              href={"/dashboard/marks?exam=" + exam.id + "&class=" + klass.id}
            >
              {p("নম্বর এন্ট্রি", "Enter marks")}
            </a>
          )}
          <StudentSearch
            students={data.roster}
            onChange={(v) => {
              query(v);
              select("");
            }}
          />
          <div
            className="result-scroll"
            tabIndex={0}
            role="region"
            aria-label={p("ফলাফল", "Results")}
          >
            <table className="dash-table">
              <thead>
                <tr>
                  {[
                    p("রোল", "Roll"),
                    p("নাম", "Name"),
                    p("মোট", "Total"),
                    "%",
                    originalRules ? "GPA" : p("গ্রেড", "Grade"),
                    p("স্থান", "Rank"),
                    p("অবস্থা", "Status"),
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.enrollment_id}>
                    <td>{r.roll}</td>
                    <td>
                      <button
                        type="button"
                        className="dash-button"
                        aria-pressed={row === r}
                        onClick={() => select(r.enrollment_id)}
                      >
                        {r.student_name} · {r.student_code}
                      </button>
                    </td>
                    <td>{r.complete ? r.total + "/" + r.maximum : "—"}</td>
                    <td>{r.complete ? r.percent : "—"}</td>
                    <td>{r.gpa?.toFixed(2) ?? r.grade ?? "—"}</td>
                    <td>{r.rank ?? "—"}</td>
                    <td>
                      {!r.complete
                        ? status.incomplete
                        : r.passed
                          ? p("উত্তীর্ণ", "Pass")
                          : p("অনুত্তীর্ণ", "Fail")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="academic-actions">
            <button
              className="dash-button"
              disabled={busy || !report.rows.length}
              onClick={() => download("class")}
            >
              {p("পুরো ক্লাস PDF", "Full class PDF")}
            </button>
            <button
              className="dash-button"
              disabled={busy || report.complete !== report.rows.length}
              onClick={() => download("zip")}
            >
              {p("সব মার্কশিট ZIP", "All marksheets ZIP")}
            </button>
          </div>
        </>
      )}
      {!originalRules && (
        <p>
          {p(
            "এই পরীক্ষার নিজস্ব গ্রেড স্কেল প্রযোজ্য।",
            "This exam uses its configured grade scale.",
          )}
        </p>
      )}
      {row && (
        <>
          <h3>
            {row.student_name} · {row.student_code} ·{" "}
            {row.complete
              ? (row.gpa?.toFixed(2) ?? row.grade ?? "—")
              : status.incomplete}
          </h3>
          <p>
            {row.complete && (
              <>
                {row.total}/{row.maximum} · {row.percent}% ·{" "}
                {p("মেধা স্থান", "Rank")} {row.rank ?? "—"} ·{" "}
                {row.passed ? p("উত্তীর্ণ", "Pass") : p("অনুত্তীর্ণ", "Fail")}
              </>
            )}
          </p>
          <p>
            {row.details
              .filter((d) => !d.pass)
              .map(
                (d) =>
                  d.name +
                  " — " +
                  (!d.entered
                    ? p("বাকি", "Missing")
                    : d.absent
                      ? p("অনুপস্থিত", "Absent")
                      : p("ফেল", "Failed")),
              )
              .join(" · ")}
          </p>
          <div className="academic-actions">
            <button
              className="dash-button primary"
              disabled={busy || !row.complete}
              onClick={() => download("single")}
            >
              {p("মার্কশিট PDF", "Marksheet PDF")}
            </button>
            <button
              className="dash-button"
              disabled={busy || !row.complete}
              onClick={() => download("print")}
            >
              {p("প্রিন্ট প্রিভিউ", "Print preview")}
            </button>
          </div>
          {manage && exam.status === "published" && (
            <CorrectMark key={row.enrollment_id} {...{ exam, klass, row }} />
          )}
          <div
            className="academic-preview"
            role="region"
            aria-label={p("মার্কশিট", "Marksheet")}
            tabIndex={0}
          >
            <AcademicCard {...base} row={row} />
          </div>
        </>
      )}
      {busy && <p role="status">{p("তৈরি হচ্ছে…", "Preparing…")}</p>}
      {error && (
        <p role="alert">
          {p(
            "PDF তৈরি করা যায়নি। A4 বিন্যাস পরীক্ষা করুন।",
            "Could not export. Check A4 layout.",
          )}
        </p>
      )}
    </section>
  );
}
