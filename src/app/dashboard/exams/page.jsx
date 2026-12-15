import { requireAdmin } from "@/lib/require-admin";
import { resultOptions } from "@/lib/result-data";
import ResultSetup from "@/components/ResultSetup";
import { B } from "@/components/Locale";
import "@/styles/results.css";
export default async function Page() {
  await requireAdmin();
  return (
    <>
      <h1 className="exam-title result-no-print">
        <B bn="পরীক্ষা পরিচালনা" en="Manage exams" />
      </h1>
      <ResultSetup options={await resultOptions()} />
    </>
  );
}

export const metadata = {
  title: "পরীক্ষা · ড্যাশবোর্ড | Exams · Dashboard | At-Taysir",
};
