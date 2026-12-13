import { HttpError } from "../utils/httpError.mjs";

const buckets = new Map();

export function enforceRateLimit(req, keyPrefix, { maxRequests = 40, windowMs = 60_000 } = {}) {
  const ip =
    String(req.headers["x-forwarded-for"] || "")
      .split(",")[0]
      .trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;

  if (entry.count > maxRequests) {
    throw new HttpError(429, "Too many authentication requests. Please wait a moment and try again.");
  }
}
