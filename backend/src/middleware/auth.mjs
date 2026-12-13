import { env } from "../config/env.mjs";
import { findValidSession } from "../models/sessionModel.mjs";
import { verifyAuthJwt } from "../utils/crypto.mjs";
import { HttpError } from "../utils/httpError.mjs";

export function parseCookies(req) {
  const header = req.headers.cookie || "";
  const map = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = decodeURIComponent(part.slice(0, idx).trim());
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

export function isHttpsRequest(req) {
  if (env.cookieSecure) return true;
  const forwardedProto = String(req?.headers?.["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return forwardedProto === "https";
}

export function buildCookie(name, value, maxAgeSeconds = null, req = null) {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${encodeURIComponent(name)}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (typeof maxAgeSeconds === "number" && Number.isFinite(maxAgeSeconds)) {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing, cookieStr]);
  } else {
    res.setHeader("Set-Cookie", [String(existing), cookieStr]);
  }
}

export function resolveSessionIdFromToken(token, expectedRole, expectedType = "access") {
  if (!token) return null;
  const payload = verifyAuthJwt(token);
  if (!payload || typeof payload !== "object") return null;
  if (expectedRole && payload.role !== expectedRole) return null;
  if (expectedType && payload.type && payload.type !== expectedType) return null;
  return typeof payload.sid === "string" ? payload.sid : null;
}

export function getCustomerSession(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[env.customerCookieName];
  const sessionId = resolveSessionIdFromToken(rawToken, "USER", "access");
  return findValidSession(sessionId, "USER");
}

export function getAdminSession(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[env.adminCookieName];
  const sessionId = resolveSessionIdFromToken(rawToken, "ADMIN", "access");
  return findValidSession(sessionId, "ADMIN");
}

export function requireCustomer(req) {
  const session = getCustomerSession(req);
  if (!session) {
    throw new HttpError(401, "Customer authentication required.");
  }
  req.user = session;
  return session;
}

export function requireAdmin(req) {
  const adminSession = getAdminSession(req);
  if (adminSession) {
    req.admin = adminSession;
    return adminSession;
  }
  if (getCustomerSession(req)) {
    throw new HttpError(403, "Forbidden: Administrator privileges required.");
  }
  throw new HttpError(401, "Unauthorized: Administrator sign-in required.");
}
