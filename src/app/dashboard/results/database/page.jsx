import { requireUser } from "@/lib/require-admin";
import { resultChoices, classResult } from "@/lib/result-data";
import { examSelection } from "@/lib/exam-selection.mjs";
import ResultFilter from "@/components/ResultFilter";
import PublishResult from "@/components/PublishResult";
import ResultSheets from "@/components/ResultSheets";
import { B } from "@/components/Locale";
import "@/styles/results.css";
export default async function Page({ searchParams }) {
  const u = await requireUser(),
    options = await resultChoices();
  const { exam, klass, exams } = examSelection(options, await searchParams);
  const manage = ["admin", "super_admin"].includes(u.role);
  const data =
    exam && klass ? await classResult(exam.id, klass.id, manage) : null;
  return (
    <>
      <h1 className="exam-title result-no-print">
        <B bn="ফলাফল" en="Results" />
      </h1>
      <ResultFilter
        key={exam?.id + ":" + klass?.id}
        options={{ ...options, exams }}
        exam={exam?.id}
        classId={klass?.id}
        path="/dashboard/results/database"
      >
        {data ? (
          <>
            <ResultSheets
              manage={manage}
              key={data.exam.revision}
              data={data}
            />
            <PublishResult exam={data.exam} />
          </>
        ) : klass ? (
          <p>
            <B
              bn="এই ক্লাসে এখনো ফলাফল নেই।"
              en="No results for this class yet."
            />
          </p>
        ) : null}
      </ResultFilter>
    </>
  );
}
export const metadata = {
  title: "ডাটাবেজ · ফলাফল | Database · Results · Dashboard | At-Taysir",
};
