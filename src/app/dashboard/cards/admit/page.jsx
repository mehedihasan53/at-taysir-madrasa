import DocumentPage from "@/components/DocumentPage";
export const metadata = {
  title: "পরীক্ষার প্রবেশপত্র · Exam Admit Card | At-Taysir",
};
export default async function Page({ searchParams }) {
  return <DocumentPage params={await searchParams} admit />;
}
