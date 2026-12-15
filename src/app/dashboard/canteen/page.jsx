import { requireAdmin } from "@/lib/require-admin";
import { academicLists } from "@/lib/academic-data";
import { allRows } from "@/lib/pos-data";
import { db } from "@/lib/db";
import POS from "@/components/CanteenPOS";
import "@/styles/pos.css";
export const metadata = { title: "ক্যান্টিন | Canteen POS" };
export default async function Page({ searchParams }) {
  const user = await requireAdmin();
  const action = (await searchParams).action;
  const { classes } = await academicLists();
  const products = !["purchase", "manage"].includes(action)
    ? []
    : await allRows(() =>
        db()
          .from("canteen_products")
          .select("*", { count: "exact" })
          .order("category")
          .order("name")
          .order("id"),
      ).catch(() => null);
  return (
    <POS
      action={action}
      actor={user.firebase_uid}
      classes={classes}
      products={products}
    />
  );
}
