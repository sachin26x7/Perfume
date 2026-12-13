import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { env } from "../config/env.mjs";
import { sha256Hex, timingSafeEqualStr } from "../utils/crypto.mjs";

export function createSession(
  userId,
  role,
  ttlMs = env.sessionTtlMs,
  { refreshTokenHash = null, userAgent = "", ipAddress = "" } = {},
) {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = now + ttlMs;
  db.prepare(`
    INSERT INTO sessions (id, user_id, role, expires_at, created_at, refresh_token_hash, user_agent, ip_address, last_active_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    role,
    expiresAt,
    nowIso,
    refreshTokenHash,
    String(userAgent || "").slice(0, 220),
    String(ipAddress || "").slice(0, 80),
    nowIso,
  );
  return { id, expiresAt, ttlSeconds: Math.floor(ttlMs / 1000) };
}

export function updateSessionRefreshHash(sessionId, nextRefreshTokenHash) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE sessions SET refresh_token_hash = ?, last_active_at = ? WHERE id = ?
  `).run(nextRefreshTokenHash, nowIso, sessionId);
}

export function verifySessionRefreshHash(sessionId, rawRefreshToken) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT s.*, u.id AS user_id, u.email, u.name, u.phone, u.role AS user_role, u.is_active
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ?
    `)
    .get(sessionId);

  if (!row) return { status: "missing" };
  if (row.expires_at < Date.now()) {
    deleteSession(sessionId);
    return { status: "expired" };
  }
  if (!row.is_active) return { status: "disabled" };

  const incomingHash = sha256Hex(rawRefreshToken);
  if (!row.refresh_token_hash || !timingSafeEqualStr(incomingHash, row.refresh_token_hash)) {
    // Reuse of rotated refresh token — revoke session immediately
    deleteSession(sessionId);
    return { status: "reuse_detected", userId: row.user_id, email: row.email, role: row.user_role };
  }

  return {
    status: "valid",
    session: {
      sessionId: row.id,
      id: row.user_id,
      email: row.email,
      name: row.name,
      phone: row.phone || "",
      role: row.user_role,
      expiresAt: row.expires_at,
    },
  };
}

export function findValidSession(sessionId, expectedRole = null) {
  if (!sessionId) return null;
  const db = getDb();
  const row = db
    .prepare(`
      SELECT s.id AS session_id, s.role AS session_role, s.expires_at,
             u.id AS user_id, u.email, u.name, u.phone, u.role AS user_role, u.is_active,
             u.two_factor_enabled
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ?
    `)
    .get(sessionId);

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    deleteSession(sessionId);
    return null;
  }
  if (!row.is_active) return null;
  if (expectedRole && (row.session_role !== expectedRole || row.user_role !== expectedRole)) {
    return null;
  }
  return {
    sessionId: row.session_id,
    id: row.user_id,
    email: row.email,
    name: row.name,
    phone: row.phone || "",
    role: row.user_role,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
  };
}

export function listActiveSessionsForUser(userId, role) {
  const db = getDb();
  const now = Date.now();
  return db
    .prepare(`
      SELECT id, role, expires_at, created_at, user_agent, ip_address, last_active_at
      FROM sessions
      WHERE user_id = ? AND role = ? AND expires_at > ?
      ORDER BY created_at DESC
    `)
    .all(userId, role, now)
    .map((r) => ({
      id: r.id,
      role: r.role,
      expiresAt: new Date(r.expires_at).toISOString(),
      createdAt: r.created_at,
      userAgent: r.user_agent || "Unknown client",
      ipAddress: r.ip_address || "Unknown IP",
      lastActiveAt: r.last_active_at || r.created_at,
    }));
}

export function deleteSession(sessionId) {
  if (!sessionId) return;
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function deleteOtherSessionsForUser(userId, keepSessionId) {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?")
    .run(userId, keepSessionId);
  return res.changes;
}

export function deleteUserSessions(userId) {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function createPasswordResetToken(userId, rawToken) {
  const db = getDb();
  const id = crypto.randomUUID();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date().toISOString();
  const expiresAt = Date.now() + env.resetTokenTtlMs;
  db.prepare(`
    INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
    VALUES (?, ?, ?, ?, NULL, ?)
  `).run(id, userId, tokenHash, expiresAt, now);
  return { id, expiresAt };
}

export function consumePasswordResetToken(rawToken) {
  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  const row = db
    .prepare(`
      SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL
    `)
    .get(tokenHash);
  if (!row) return null;
  if (row.expires_at < Date.now()) return null;

  const now = new Date().toISOString();
  db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").run(now, row.id);
  return row.user_id;
}
