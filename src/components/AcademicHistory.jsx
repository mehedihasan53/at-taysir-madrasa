import { studentReports } from "@/lib/result-data";
import { B } from "./Locale";
import ResultSheets from "./ResultSheets";
import "@/styles/results.css";
export default async function AcademicHistory({ id }) {
  const reports = await studentReports(id);
  return (
    <section className="dash-panel">
      <h2>
        <B bn="একাডেমিক ফলাফল" en="Academic results" />
      </h2>
      {!reports.length && (
        <p>
          <B bn="এখনও ফলাফল নেই" en="No exam history yet" />
        </p>
      )}
      {reports.map(({ exam, klass, row, originalRules }) => (
        <details key={row.enrollment_id + exam.id}>
          <summary>
            {exam.academic_years.name} · {exam.name} · {klass.name} ·{" "}
            <B
              bn={
                exam.status === "published"
                  ? "প্রকাশিত"
                  : row.complete
                    ? "খসড়া"
                    : "অসম্পূর্ণ"
              }
              en={
                exam.status === "published"
                  ? "Published"
                  : row.complete
                    ? "Draft"
                    : "Incomplete"
              }
            />{" "}
            · {row.complete ? row.total + "/" + row.maximum : "—"}
          </summary>
          <ResultSheets individual={{ exam, klass, row, originalRules }} />
        </details>
      ))}
    </section>
  );
}
