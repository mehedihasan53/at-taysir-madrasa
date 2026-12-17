import "server-only";
import { studentActor, fail } from "./student-api";

// A stage is diagnostic only. Never include submitted values or database errors.
export async function cardSave(req, handler) {
  let stage = "access";
  let result;
  try {
    const { user, response } = await studentActor(req);
    if (response) result = response;
    else {
      stage = "validation";
      result = await handler(user, (step) => {
        stage = step;
      });
    }
  } catch {
    result = fail("Save could not be confirmed. Refresh before retrying.", 503);
  }
  result.headers.set("X-Save-Stage", result.ok ? "verified" : stage);
  result.headers.set("Cache-Control", "no-store");
  return result;
}
