import "server-only";
import { db, checked } from "./db";
import { indexStudent, suggestions } from "./pos.mjs";
import { studentCanteenBalance } from "./canteen-data";

export async function allRows(query) {
  const rows = [];
  do {
    const result = await query().range(rows.length, rows.length + 499);
    const data = checked(result);
    rows.push(...data);
    if (!data.length || rows.length >= result.count) return rows;
  } while (true);
}
const directory = (collection = false) => {
  const query = db()
    .from("canteen_student_directory")
    .select(
      "student_id,enrollment_id,student_name,student_code,class_id,class_name,roll,year_name",
      { count: "exact" },
    )

    .order("roll")
    .order("student_id");
  return collection ? query : query.eq("can_charge", true);
};
const caches = new Map();
export async function photos(rows) {
  if (!rows.length) return [];
  const ids = new Set(
    checked(
      await db()
        .from("students")
        .select("id")
        .in(
          "id",
          rows.map((s) => s.student_id),
        )
        .not("photo", "is", null),
    ).map((s) => s.id),
  );
  return rows.map((s) => ({ ...s, photo: ids.has(s.student_id) }));
}
export async function lookup({ student, classId, q, collection = false }) {
  collection = collection === true;
  let cache = caches.get(collection);
  if (student) {
    const row = checked(
      await directory(collection).eq("student_id", student).maybeSingle(),
    );
    if (!row) return null;
    const [profile, balance] = await Promise.all([
      photos([row]),
      studentCanteenBalance(student),
    ]);
    return { ...profile[0], balance };
  }
  if (classId)
    return allRows(() => directory(collection).eq("class_id", classId));
  if (!cache || Date.now() > cache.until) {
    const next = {
      until: Date.now() + 20000,
      index: allRows(() => directory(collection)).then((rows) =>
        rows.map(indexStudent),
      ),
    };
    cache = next;
    caches.set(collection, next);
    next.index.catch(() => {
      if (caches.get(collection) === next) caches.delete(collection);
    });
  }
  return photos(suggestions(await cache.index, q));
}
