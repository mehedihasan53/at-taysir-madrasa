import DocumentPage from "@/components/DocumentPage";
export const metadata = { title: "শিক্ষার্থী পরিচয়পত্র · Student ID | At-Taysir" };
export default async function Page({ searchParams }) {
  return <DocumentPage params={await searchParams} admit={false} />;
}
