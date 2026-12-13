import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { listActiveSessionsForUser } from "../models/sessionModel.mjs";
import { HttpError } from "../utils/httpError.mjs";

const WINDOW_MS = 15 * 60 * 1000;
const SOFT_LOCK_THRESHOLD = 5;
const HARD_LOCK_THRESHOLD = 8;

export function getClientIp(req) {
  return (
    String(req.headers["x-forwarded-for"] || "")
      .split(",")[0]
      .trim() ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

export function recordSecurityEvent({
  eventType,
  userId = null,
  email = "",
  ipAddress = "",
  userAgent = "",
  portal = "storefront",
  details = {},
}) {
  try {
    const db = getDb();
    const safeDetails = { ...details };
    for (const sensitiveKey of ["password", "token", "secret", "passwordHash", "jwt"]) {
      if (sensitiveKey in safeDetails) safeDetails[sensitiveKey] = "[REDACTED]";
    }
    db.prepare(`
      INSERT INTO security_events (id, event_type, user_id, email, ip_address, user_agent, portal, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `sec-${crypto.randomUUID()}`,
      eventType,
      userId,
      String(email || "").toLowerCase().slice(0, 120),
      String(ipAddress || "").slice(0, 80),
      String(userAgent || "").slice(0, 220),
      portal,
      JSON.stringify(safeDetails),
      new Date().toISOString(),
    );
  } catch {
    // Do not break auth flows on non-critical logging errors
  }
}

export async function checkBruteForceGuard({ email, ipAddress, portal }) {
  const db = getDb();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const now = Date.now();

  const row = db
    .prepare(
      "SELECT * FROM login_attempts WHERE email = ? AND ip_address = ? AND portal = ?",
    )
    .get(cleanEmail, ipAddress, portal);

  if (!row) return;

  if (row.locked_until && row.locked_until > now) {
    const retryAfterSec = Math.max(1, Math.ceil((row.locked_until - now) / 1000));
    throw new HttpError(
      429,
      `Too many unsuccessful attempts. Please wait ${retryAfterSec} seconds before retrying.`,
      { retryAfterSeconds: retryAfterSec },
    );
  }

  // Progressive delay on consecutive recent failed attempts (non-blocking async wait)
  if (now - row.first_failed_at <= WINDOW_MS && row.fail_count >= 2) {
    const delayMs = Math.min(1200, 180 * Math.pow(2, row.fail_count - 2));
    await new Promise((r) => setTimeout(r, delayMs));
  }
}

export function recordFailedAttempt({ email, ipAddress, userAgent = "", portal, reason = "bad_credentials" }) {
  const db = getDb();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const now = Date.now();

  const existing = db
    .prepare("SELECT * FROM login_attempts WHERE email = ? AND ip_address = ? AND portal = ?")
    .get(cleanEmail, ipAddress, portal);

  let nextFailCount = 1;
  let firstFailedAt = now;
  let lockedUntil = null;

  if (existing && now - existing.first_failed_at <= WINDOW_MS) {
    nextFailCount = Number(existing.fail_count || 0) + 1;
    firstFailedAt = existing.first_failed_at;
  }

  if (nextFailCount >= HARD_LOCK_THRESHOLD) {
    lockedUntil = now + 10 * 60 * 1000;
  } else if (nextFailCount >= SOFT_LOCK_THRESHOLD) {
    lockedUntil = now + 2 * 60 * 1000;
  }

  if (existing) {
    db.prepare(`
      UPDATE login_attempts
      SET fail_count = ?, first_failed_at = ?, last_failed_at = ?, locked_until = ?
      WHERE id = ?
    `).run(nextFailCount, firstFailedAt, now, lockedUntil, existing.id);
  } else {
    db.prepare(`
      INSERT INTO login_attempts (id, email, ip_address, portal, fail_count, first_failed_at, last_failed_at, locked_until)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`la-${crypto.randomUUID()}`, cleanEmail, ipAddress, portal, nextFailCount, firstFailedAt, now, lockedUntil);
  }

  recordSecurityEvent({
    eventType: lockedUntil ? "LOCKOUT_TRIGGERED" : "LOGIN_FAILED",
    email: cleanEmail,
    ipAddress,
    userAgent,
    portal,
    details: { reason, failCount: nextFailCount },
  });
}

export function clearFailedAttempts({ email, ipAddress, portal }) {
  const db = getDb();
  const cleanEmail = String(email || "").trim().toLowerCase();
  db.prepare(
    "DELETE FROM login_attempts WHERE email = ? AND ip_address = ? AND portal = ?",
  ).run(cleanEmail, ipAddress, portal);
}

export function getAdminSecurityOverview(adminUserId, currentSessionId) {
  const db = getDb();
  const adminRow = db
    .prepare("SELECT id, email, name, two_factor_enabled, last_login_at FROM users WHERE id = ?")
    .get(adminUserId);

  const activeSessions = listActiveSessionsForUser(adminUserId, "ADMIN").map((s) => ({
    ...s,
    isCurrent: s.id === currentSessionId,
  }));

  const events = db
    .prepare("SELECT * FROM security_events WHERE portal = 'admin' OR user_id = ? ORDER BY created_at DESC LIMIT 40")
    .all(adminUserId)
    .map((e) => ({
      id: e.id,
      eventType: e.event_type,
      email: e.email,
      ipAddress: e.ip_address,
      userAgent: e.user_agent,
      portal: e.portal,
      details: JSON.parse(e.details_json || "{}"),
      createdAt: e.created_at,
    }));

  const loginHistory = events.filter((e) => e.eventType === "LOGIN_SUCCESS").slice(0, 15);
  const failedAttempts = events.filter(
    (e) => e.eventType === "LOGIN_FAILED" || e.eventType === "LOCKOUT_TRIGGERED" || e.eventType === "2FA_FAILED",
  ).slice(0, 15);

  const recoveryCodesCount = Number(
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_recovery_codes WHERE user_id = ? AND used_at IS NULL")
      .get(adminUserId)?.count || 0,
  );

  return {
    twoFactorEnabled: Boolean(adminRow?.two_factor_enabled),
    recoveryCodesRemaining: recoveryCodesCount,
    lastLoginAt: adminRow?.last_login_at || null,
    activeSessions,
    loginHistory,
    failedAttempts,
    recentEvents: events,
  };
}
