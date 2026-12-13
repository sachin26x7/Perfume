import { HttpError } from "../utils/httpError.mjs";

export function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

export function handleError(err, res) {
  if (err instanceof HttpError) {
    if (err.statusCode === 429 && err.details?.retryAfterSeconds) {
      res.setHeader("Retry-After", String(err.details.retryAfterSeconds));
    }
    sendJson(res, err.statusCode, {
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  const msg = String(err?.message || "");
  if (msg.includes("UNIQUE constraint failed")) {
    sendJson(res, 409, { error: "A record with that unique identifier already exists." });
    return;
  }

  console.error("[Maison Ambre API Error]", { name: err?.name, message: msg });
  sendJson(res, 500, { error: "Internal server error." });
}
