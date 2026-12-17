// Keep a submitted, small same-origin write alive during navigation. Never replay it.
export async function saveRequest(path, method, data) {
  const body = JSON.stringify(data);
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: new TextEncoder().encode(body).length <= 20000,
    });
  } catch (error) {
    console.warn("[Save] network failure; check saved state before retrying");
    throw error;
  }
  if (!res.ok)
    console.warn(
      "[Save]",
      res.status,
      res.headers.get("X-Save-Stage") || "request",
    );
  return res;
}
