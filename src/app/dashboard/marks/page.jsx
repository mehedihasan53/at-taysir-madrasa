import { requireUser } from "@/lib/require-admin";
import { resultChoices, classResult } from "@/lib/result-data";
import { examSelection } from "@/lib/exam-selection.mjs";
import ResultFilter from "@/components/ResultFilter";
import MarksGrid from "@/components/MarksGrid";
import { B } from "@/components/Locale";
import "@/styles/results.css";
export default async function Page({ searchParams }) {
  const u = await requireUser(),
    options = await resultChoices(true);
  const { exam, klass, exams } = examSelection(options, await searchParams);
  const data =
    exam && klass
      ? await classResult(
          exam.id,
          klass.id,
          ["admin", "super_admin"].includes(u.role),
        )
      : null;
  return (
    <>
      <h1 className="exam-title result-no-print">
        <B bn="নম্বর এন্ট্রি" en="Enter marks" />
      </h1>
      <ResultFilter
        key={exam?.id + ":" + klass?.id}
        options={{ ...options, exams }}
        exam={exam?.id}
        classId={klass?.id}
        path="/dashboard/marks"
      >
        {data?.exam.status === "active" ? (
          <MarksGrid key={data.exam.revision} data={data} />
        ) : klass ? (
          <p>
            <B
              bn="এই ক্লাসে নম্বর দেওয়ার জন্য কোনো শিক্ষার্থী পাওয়া যায়নি।"
              en="No eligible roster was found for this class."
            />
          </p>
        ) : null}
      </ResultFilter>
    </>
  );
}
export const metadata = {
  title: "নম্বর · ড্যাশবোর্ড | Marks · Dashboard | At-Taysir",
};
