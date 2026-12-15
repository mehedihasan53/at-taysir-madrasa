import { requireAdmin } from "@/lib/require-admin";
import { academicLists } from "@/lib/academic-data";
import { allRows } from "@/lib/pos-data";
import { db } from "@/lib/db";
import POS from "@/components/CanteenPOS";
import "@/styles/pos.css";
export const metadata = { title: "ক্যান্টিন | Canteen POS" };
export default async function Page() {
  const user = await requireAdmin();
  const { classes } = await academicLists();
  const products = await allRows(() =>
    db()
      .from("canteen_products")
      .select("*", { count: "exact" })
      .order("category")
      .order("name")
      .order("id"),
  ).catch(() => null);
  return (
    <POS actor={user.firebase_uid} classes={classes} products={products} />
  );
}
