"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "./Locale";
import { decimal } from "@/lib/result-policy.mjs";

export default function CorrectMark({ exam, klass, row }) {
  const { pick: p } = useLocale(),
    router = useRouter();
  const [subject, choose] = useState(row.details[0]),
    [isAbsent, markAbsent] = useState(row.details[0].absent),
    [busy, wait] = useState(false),
    [error, fail] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      absent = f.has("absent"),
      score = absent ? null : decimal(f.get("score"), subject.maximum_marks);
    if (busy) return;
    if (!absent && score === null) {
      fail(true);
      return;
    }
    if (
      !confirm(
        [
          row.student_code,
          row.student_name,
          subject.name,
          subject.score ?? "AB",
          "→",
          score ?? "AB",
          p("প্রকাশিত ফল সংশোধন করবেন?", "Correct published marks?"),
        ].join(" "),
      )
    )
      return;
    wait(true);
    fail(false);
    try {
      const response = await fetch("/api/results/marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_id: exam.id,
          class_id: klass.id,
          revision: exam.revision,
          correction: f.get("reason"),
          cells: [
            {
              enrollment_id: row.enrollment_id,
              exam_subject_id: subject.id,
              score,
              absent,
            },
          ],
        }),
      });
      if (!response.ok) throw Error();
      router.refresh();
    } catch {
      fail(true);
      wait(false);
    }
  }
  return (
    <details>
      <summary>{p("প্রকাশিত নম্বর সংশোধন", "Correct published mark")}</summary>
      <form className="dash-form" onSubmit={submit}>
        <label>
          {p("বিষয়", "Subject")}
          <select
            disabled={busy}
            value={subject.id}
            onChange={(e) => {
              const d = row.details.find((d) => d.id === e.target.value);
              choose(d);
              markAbsent(d.absent);
            }}
          >
            {row.details.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset disabled={busy} key={subject.id}>
          <label>
            {p("নম্বর", "Marks")}
            <input
              name="score"
              disabled={isAbsent}
              required={!isAbsent}
              inputMode="decimal"
              defaultValue={subject.score ?? ""}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="absent"
              checked={isAbsent}
              onChange={(e) => markAbsent(e.target.checked)}
            />
            {p("অনুপস্থিত", "Absent")}
          </label>
          <label>
            {p("কারণ", "Reason")}
            <input required minLength={3} maxLength={300} name="reason" />
          </label>
          <button className="dash-button">{p("সংশোধন করুন", "Correct")}</button>
        </fieldset>
        {error && (
          <p role="alert">
            {p(
              "সংশোধন হয়নি। নম্বর যাচাই করে পাতা রিফ্রেশ করুন।",
              "Not corrected. Check marks and reload.",
            )}
          </p>
        )}
      </form>
    </details>
  );
}
