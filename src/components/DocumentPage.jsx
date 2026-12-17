import { requireAdmin } from "@/lib/require-admin";
import { documentData } from "@/lib/document-data";
import CardStudio from "./CardStudio";
import "@/styles/documents.css";
export default async function DocumentPage({ admit, params }) {
  await requireAdmin();
  const data = await documentData(admit, params);
  return (
    <CardStudio
      key={[admit, data.exam?.id, data.year?.id, data.klass?.id].join(":")}
      admit={admit}
      {...data}
    />
  );
}
