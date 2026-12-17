import { requireAdmin } from "@/lib/require-admin";
import { institutionContact } from "@/lib/institution";
import InstitutionForm from "@/components/InstitutionForm";
import { B } from "@/components/Locale";
export const metadata = {
  title: "প্রতিষ্ঠানের সেটিংস · Institution settings | At-Taysir",
};
export default async function Page() {
  await requireAdmin();
  const contact = await institutionContact();
  return (
    <>
      <header className="dash-heading">
        <h1>
          <B bn="প্রতিষ্ঠানের সেটিংস" en="Institution settings" />
        </h1>
      </header>
      <InstitutionForm key={contact.version} contact={contact} />
    </>
  );
}
