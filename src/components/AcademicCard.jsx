import { useId } from "react";
import ResultSheet from "../../reference/result-generator/src/components/ResultSheet";
import { DEFAULT_SCHOOL } from "../../reference/result-generator/src/data/madrasahData";
import { sheetProps } from "@/lib/academic-report.mjs";
import "@/styles/academic-card.css";

export default function AcademicCard({
  exam,
  klass,
  row,
  originalRules,
  group,
  page,
}) {
  const id = useId();
  function identify(node) {
    if (!node) return;
    node.id = id;
    node.querySelector(".merit-position h3").id = id + "-merit";
    node
      .querySelector(".merit-position")
      .setAttribute("aria-labelledby", id + "-merit");
  }
  const draft = exam.status !== "published" ? "খসড়া · DRAFT · " : "";
  const title =
    exam.name + " · " + exam.academic_years.name + " · " + klass.name;
  const school = { ...DEFAULT_SCHOOL, exam: exam.name };
  if (group)
    return (
      <div className="academic-paper">
        <section className="custom-card">
          <h2>{school.name}</h2>
          <p>{school.address}</p>
          <h3>
            {draft}
            {title}
          </h3>
          <ol>
            {group[0].details.map((d) => (
              <li key={d.id}>
                {d.name} ({Number(d.maximum_marks)})
              </li>
            ))}
          </ol>
          <table style={{ fontSize: 11 }}>
            <thead>
              <tr>
                <th>রোল</th>
                <th>শিক্ষার্থী</th>
                {group[0].details.map((d, i) => (
                  <th key={d.id}>{i + 1}</th>
                ))}
                <th>মোট</th>
                <th>{originalRules ? "GPA" : "গ্রেড"}</th>
                <th>স্থান</th>
                <th>ফল</th>
              </tr>
            </thead>
            <tbody>
              {group.map((r) => (
                <tr key={r.enrollment_id}>
                  <td>{r.roll}</td>
                  <td>
                    {r.student_name}
                    <br />
                    {r.student_code}
                  </td>
                  {r.details.map((d) => (
                    <td key={d.id}>{d.absent ? "AB" : (d.score ?? "—")}</td>
                  ))}
                  <td>{r.complete ? r.total : "—"}</td>
                  <td>{r.gpa?.toFixed(2) ?? r.grade ?? "—"}</td>
                  <td>{r.rank ?? "—"}</td>
                  <td>{!r.complete ? "অসম্পূর্ণ" : r.passed ? "পাস" : "ফেল"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>AB = অনুপস্থিত · — = প্রযোজ্য নয় বা অসম্পূর্ণ · {page}</p>
        </section>
      </div>
    );
  return (
    <div
      className={
        "academic-paper rank-" +
        row.rank +
        (row.details.length > 9 ? " compact" : "")
      }
    >
      {originalRules && row.complete ? (
        <ResultSheet
          ref={identify}
          school={school}
          {...sheetProps(row, exam, klass)}
        />
      ) : (
        <section className="custom-card">
          <h2>{school.name}</h2>
          <p>{school.address}</p>
          <h3>{title}</h3>
          <p>
            {row.student_name} · রোল {row.roll}
          </p>
          <table>
            <thead>
              <tr>
                {["বিষয়", "পূর্ণমান", "পাস", "প্রাপ্ত", "সর্বোচ্চ", "গ্রেড"].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {row.details.map((d) => (
                <tr key={d.id}>
                  <td>{d.name}</td>
                  <td>{d.maximum_marks}</td>
                  <td>{d.pass_marks}</td>
                  <td>{d.absent ? "অনুপস্থিত" : (d.score ?? "—")}</td>
                  <td>{d.highest ?? "—"}</td>
                  <td>{d.grade ?? (d.entered && !d.pass ? "F" : "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {!row.complete
              ? "অসম্পূর্ণ"
              : (row.passed ? "উত্তীর্ণ" : "অনুত্তীর্ণ") +
                " · " +
                row.total +
                "/" +
                row.maximum +
                " · " +
                row.percent +
                "% · " +
                (row.grade ?? "—")}
          </p>
          <div className="result-sign">
            <span>শ্রেণি শিক্ষক</span>
            <span>পরিচালক</span>
          </div>
        </section>
      )}
      <div className="paper-id">
        {draft}
        {row.student_code} · মেধা স্থান {row.rank ?? "—"} ·{" "}
        {row.complete ? row.percent + "%" : "অসম্পূর্ণ"}
      </div>
    </div>
  );
}
