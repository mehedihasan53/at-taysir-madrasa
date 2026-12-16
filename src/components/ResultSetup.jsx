"use client";
import { orderedExams, examName, termIndex } from "@/lib/exam-selection.mjs";
import { defaultYear } from "@/lib/student-policy.mjs";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { B, useLocale, L } from "./Locale";
import { ORIGINAL_SCALE_NAME } from "@/lib/legacy-result-policy.mjs";
const Label = ({ bn, en, children }) => (
  <label>
    <B bn={bn} en={en} />
    {children}
  </label>
);
const Opt = ({ rows, format = (x) => x.name }) => (
  <>
    <option value="">
      <B bn="নির্বাচন করুন" en="Select" />
    </option>
    {rows.map((x) => (
      <option key={x.id} value={x.id}>
        {format(x)}
      </option>
    ))}
  </>
);
export default function ResultSetup({ options: o }) {
  const router = useRouter(),
    { pick, t } = useLocale();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [bad, setBad] = useState(false),
    [bands, setBands] = useState([
      { label: "", min_percent: "", grade_point: "" },
      { label: "", min_percent: "0", grade_point: "" },
    ]);
  const draft = o.exams.filter(
    (x) =>
      x.status === "draft" &&
      !o.scales.some(
        (s) => s.id === x.grade_scale_id && s.name === ORIGINAL_SCALE_NAME,
      ),
  );
  const [config, setConfig] = useState({ klass: "", subject: "" });
  const customExam = config.exam ?? (draft.length === 1 ? draft[0].id : "");
  const existing = o.configured.find(
    (c) =>
      c.exam_id === customExam &&
      c.class_id === config.klass &&
      c.subject_id === config.subject,
  );
  async function send(action, data, form) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setBad(false);
    try {
      const r = await fetch("/api/results/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...data }),
      });
      const b = await r.json();
      if (!r.ok) throw Error(b.error);
      setMessage(
        action === "original_exam"
          ? pick(
              "খসড়া তৈরি হয়েছে। বিষয় দেখে পরীক্ষা চালু করুন।",
              "Draft created. Review subjects and activate the exam.",
            )
          : pick("সংরক্ষিত হয়েছে", "Saved"),
      );
      if (action === "exam_subject")
        setConfig((prev) => ({ ...prev, subject: "" }));
      else form?.reset();
      router.refresh();
    } catch (e) {
      setBad(true);
      setMessage(e.message || "Server unavailable.");
    } finally {
      setBusy(false);
    }
  }
  function submit(action, e) {
    e.preventDefault();
    const f = e.currentTarget;
    send(
      action,
      {
        ...Object.fromEntries(new FormData(f)),
        ...(action === "scale" ? { bands } : {}),
      },
      f,
    );
  }
  const btn = (
    <button className="dash-button primary" disabled={busy}>
      <B bn="সংরক্ষণ করুন" en="Save" />
    </button>
  );
  const update = (i, k, v) =>
    setBands((old) => old.map((b, j) => (i === j ? { ...b, [k]: v } : b)));
  const years = o.years.filter((y) => y.status === "active"),
    year = defaultYear(years);
  const names = [
    ...new Set([
      ...o.exams.map((e) => e.name).filter((n) => termIndex(n) < 0),

      "অর্ধবার্ষিক পরীক্ষা",
    ]),
  ];
  const recent = orderedExams(o.exams).filter((e) =>
    ["active", "draft"].includes(e.status),
  );
  const history = o.exams.filter((e) => !recent.includes(e));
  function item(e) {
    const configured = o.configured.filter((c) => c.exam_id === e.id);
    const classes = [...new Set(configured.map((c) => c.class_id))];
    const params = new URLSearchParams({ exam: e.id });
    if (classes.length === 1) params.set("class", classes[0]);
    return (
      <article className="exam-row" key={e.id}>
        <div>
          <strong>
            {examName(e.name, pick)} · {e.academic_years?.name}
          </strong>
          <small>
            {{
              draft: pick("খসড়া", "Draft"),
              active: pick("চালু", "Active"),
              published: pick("প্রকাশিত", "Published"),
              archived: pick("আর্কাইভ", "Archived"),
            }[e.status] || e.status}
          </small>
          {configured.length ? (
            <details>
              <summary>
                {pick("ক্লাস ও বিষয়", "Classes and subjects")} ({classes.length})
              </summary>
              {classes.map((id) => {
                const group = configured.filter((c) => c.class_id === id);
                return (
                  <p key={id}>
                    <strong>{t(group[0].classes?.name)}</strong> ·{" "}
                    {group
                      .map(
                        (c) =>
                          t(c.subjects?.name) +
                          " (" +
                          Number(c.pass_marks) +
                          "/" +
                          Number(c.maximum_marks) +
                          ")",
                      )
                      .join(" · ")}
                  </p>
                );
              })}
            </details>
          ) : (
            <small>
              {pick(
                "বিশেষ সেটিংসে বিষয় যোগ করুন",
                "Add subjects under advanced settings",
              )}
            </small>
          )}
        </div>
        {e.status === "draft" && (
          <button
            disabled={busy || !classes.length}
            className="dash-button primary"
            onClick={() => {
              if (
                confirm(
                  pick(
                    "চালু করলে শিক্ষার্থী ও বিষয়ের তালিকা লক হবে। চালু করবেন?",
                    "Activation locks the roster and subjects. Activate?",
                  ),
                )
              )
                send("activate", { exam_id: e.id });
            }}
          >
            {pick("চালু করুন", "Activate")}
          </button>
        )}
        {e.status === "active" && (
          <a
            className="dash-button primary"
            href={"/dashboard/marks?exam=" + e.id}
          >
            {pick("নম্বর দিন", "Enter marks")}
          </a>
        )}
        {["active", "published"].includes(e.status) && (
          <a
            className="dash-button"
            href={"/dashboard/results/database?" + params}
          >
            {pick("ফলাফল", "Results")}
          </a>
        )}
      </article>
    );
  }
  return (
    <div className="result-module exam-setup">
      {message && (
        <p
          role={bad ? "alert" : "status"}
          className={bad ? "dash-alert" : "dash-muted"}
        >
          {t(message)}
        </p>
      )}
      {recent.length > 0 && (
        <section className="dash-panel">{recent.map(item)}</section>
      )}
      <details className="dash-panel" open={!recent.length}>
        <summary>{pick("অতিরিক্ত পরীক্ষা", "Additional exam")}</summary>
        {years.length ? (
          <form
            className="dash-form exam-create"
            onSubmit={(e) => submit("original_exam", e)}
          >
            <Label bn="পরীক্ষার নাম" en="Exam name">
              <input
                list="exam-names"
                name="name"
                maxLength={100}
                required
                placeholder={pick("বাছুন বা লিখুন", "Choose or type")}
              />
            </Label>
            <Label bn="শিক্ষাবর্ষ" en="Academic year">
              <select name="year_id" required defaultValue={year?.id}>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </Label>
            <button className="dash-button primary" disabled={busy}>
              {pick("খসড়া তৈরি করুন", "Create draft")}
            </button>
          </form>
        ) : (
          <p>
            {pick("আগে শিক্ষাবর্ষ চালু করুন।", "Activate an academic year first.")}
          </p>
        )}
        <p className="dash-muted">
          {pick(
            "মূল নিয়ম অনুযায়ী ক্লাস, বিষয় ও গ্রেড স্বয়ংক্রিয়ভাবে যুক্ত হবে। পূর্ণমান ১০০, পাস ৩৩।",
            "Original rules add classes, subjects and grades automatically. Full marks 100, pass 33.",
          )}
        </p>
      </details>
      <datalist id="exam-names">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {history.length > 0 && (
        <details className="dash-panel">
          <summary>
            {pick("আগের পরীক্ষা", "Past exams")} ({history.length})
          </summary>
          {history.map(item)}
        </details>
      )}
      <details className="dash-panel exam-advanced">
        <summary>{pick("বিশেষ সেটিংস", "Advanced settings")}</summary>
        <details>
          <summary>
            <B bn="১. বিষয় তৈরি" en="1. Create subject" />
          </summary>
          <form className="dash-form" onSubmit={(e) => submit("subject", e)}>
            <Label bn="বিষয়ের নাম" en="Subject name">
              <input name="name" required maxLength={100} />
            </Label>
            <Label bn="কোড (English)" en="Code (English)">
              <input
                name="code"
                required
                pattern="[a-z0-9_-]+"
                maxLength={32}
              />
            </Label>
            {btn}
          </form>
          <p className="dash-muted">
            {o.subjects.map((s) => s.name).join(" · ") || "—"}
          </p>
        </details>
        <details>
          <summary>
            <B bn="২. গ্রেড স্কেল" en="2. Grade scale" />
          </summary>
          <form className="dash-form" onSubmit={(e) => submit("scale", e)}>
            <Label bn="স্কেলের নাম" en="Scale name">
              <input name="name" required maxLength={80} />
            </Label>
            <Label bn="ভার্সন" en="Version">
              <input
                name="version"
                type="number"
                min="1"
                max="9999"
                defaultValue="1"
                required
              />
            </Label>
            <div
              className="dash-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="??????????? ???? ????? / Scrollable data table"
            >
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>
                      <B bn="গ্রেড" en="Grade" />
                    </th>
                    <th>
                      <B bn="ন্যূনতম %" en="Minimum %" />
                    </th>
                    <th>
                      <B bn="পয়েন্ট (ঐচ্ছিক)" en="Point (optional)" />
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {bands.map((b, i) => (
                    <tr key={i}>
                      <td>
                        <input
                          aria-label={pick("গ্রেড", "Grade") + " " + (i + 1)}
                          value={b.label}
                          required
                          onChange={(e) => update(i, "label", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          aria-label={
                            pick("ন্যূনতম শতাংশ", "Minimum percent") +
                            " " +
                            (i + 1)
                          }
                          value={b.min_percent}
                          required
                          inputMode="decimal"
                          onChange={(e) =>
                            update(i, "min_percent", e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label={pick("পয়েন্ট", "Point") + " " + (i + 1)}
                          value={b.grade_point}
                          inputMode="decimal"
                          onChange={(e) =>
                            update(i, "grade_point", e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="dash-button"
                          aria-label={
                            pick("গ্রেড মুছুন", "Remove band") + " " + (i + 1)
                          }
                          disabled={bands.length <= 2}
                          onClick={() =>
                            setBands((old) => old.filter((_, j) => j !== i))
                          }
                        >
                          −
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="dash-button"
              disabled={bands.length >= 20}
              onClick={() =>
                setBands((old) => [
                  ...old,
                  { label: "", min_percent: "", grade_point: "" },
                ])
              }
            >
              <B bn="গ্রেড যোগ করুন" en="Add band" />
            </button>
            <small>
              <B
                bn="একটি গ্রেডের ন্যূনতম শতাংশ অবশ্যই ০ হবে।"
                en="One band must start at 0%."
              />
            </small>
            {btn}
          </form>
          {o.scales.map((s) => (
            <p key={s.id} className="dash-muted">
              {s.name} v{s.version}:{" "}
              {s.grade_bands
                .map((b) => `${b.label} ≥ ${b.min_percent}%`)
                .join(" · ")}
            </p>
          ))}
        </details>
        <details>
          <summary>
            <B bn="৩. পরীক্ষা তৈরি" en="3. Create exam" />
          </summary>
          <form className="dash-form" onSubmit={(e) => submit("exam", e)}>
            <Label bn="পরীক্ষার নাম" en="Exam name">
              <input name="name" list="exam-names" required maxLength={100} />
            </Label>
            <Label bn="শিক্ষাবর্ষ" en="Academic year">
              <select name="year_id" required defaultValue={year?.id}>
                <Opt rows={o.years.filter((y) => y.status === "active")} />
              </select>
            </Label>
            <Label bn="গ্রেড স্কেল" en="Grade scale">
              <select name="scale_id" required>
                <Opt
                  rows={o.scales.filter(
                    (s) =>
                      s.status === "active" && s.name !== ORIGINAL_SCALE_NAME,
                  )}
                  format={(x) => `${x.name} v${x.version}`}
                />
              </select>
            </Label>
            {btn}
          </form>
        </details>
        <details>
          <summary>
            <B bn="৪. ক্লাসের বিষয় ও নম্বর" en="4. Class subjects and marks" />
          </summary>
          <form
            className="dash-form"
            onSubmit={(e) => submit("exam_subject", e)}
          >
            <Label bn="পরীক্ষা" en="Exam">
              <select
                name="exam_id"
                required
                value={customExam}
                onChange={(e) =>
                  setConfig({ exam: e.target.value, klass: "", subject: "" })
                }
                key={draft.length}
              >
                <Opt
                  rows={draft}
                  format={(e) => e.name + " · " + e.academic_years?.name}
                />
              </select>
            </Label>
            <Label bn="ক্লাস" en="Class">
              <select
                name="class_id"
                required
                value={config.klass}
                onChange={(e) =>
                  setConfig({ ...config, klass: e.target.value, subject: "" })
                }
              >
                <Opt
                  rows={o.classes.filter((c) => c.status === "active")}
                  format={(c) => t(c.name)}
                />
              </select>
            </Label>
            <Label bn="বিষয়" en="Subject">
              <select
                name="subject_id"
                required
                value={config.subject}
                onChange={(e) =>
                  setConfig({ ...config, subject: e.target.value })
                }
              >
                <Opt rows={o.subjects.filter((s) => s.status === "active")} />
              </select>
            </Label>
            {existing && (
              <small>
                {pick(
                  "আগের নম্বর দেখানো হচ্ছে। সংরক্ষণ করলে তা বদলাবে।",
                  "Existing values shown. Saving will update them.",
                )}
              </small>
            )}
            <Label bn="পূর্ণমান" en="Full marks">
              <input
                name="maximum"
                key={config.subject + ":" + (existing?.id || "new")}
                defaultValue={existing?.maximum_marks ?? 100}
                inputMode="decimal"
                required
              />
            </Label>
            <Label bn="পাশ নম্বর" en="Pass marks">
              <input
                name="pass"
                key={config.subject + ":" + (existing?.id || "new")}
                defaultValue={existing?.pass_marks ?? 33}
                inputMode="decimal"
                required
              />
            </Label>
            {btn}
          </form>
        </details>
      </details>
    </div>
  );
}
