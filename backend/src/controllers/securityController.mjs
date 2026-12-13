import crypto from "node:crypto";
import QRCode from "qrcode";
import { getDb } from "../config/db.mjs";
import { requireAdmin } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { deleteOtherSessionsForUser } from "../models/sessionModel.mjs";
import { findUserById } from "../models/userModel.mjs";
import { getAdminSecurityOverview, getClientIp, recordSecurityEvent } from "../services/securityService.mjs";
import { sha256Hex, verifyPasswordHash } from "../utils/crypto.mjs";
import { HttpError } from "../utils/httpError.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  generateRecoveryCodes,
  verifyTotpCode,
} from "../utils/totp.mjs";

export async function handleGetAdminSecurity(req, res) {
  const admin = requireAdmin(req);
  const overview = getAdminSecurityOverview(admin.id, admin.sessionId);
  sendJson(res, 200, overview);
}

export async function handleRevokeOtherAdminSessions(req, res) {
  const admin = requireAdmin(req);
  const count = deleteOtherSessionsForUser(admin.id, admin.sessionId);
  recordSecurityEvent({
    eventType: "SESSIONS_REVOKED",
    userId: admin.id,
    email: admin.email,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
    portal: "admin",
    details: { revokedCount: count },
  });
  sendJson(res, 200, { revokedCount: count });
}

export async function handleSetupAdmin2FA(req, res) {
  const admin = requireAdmin(req);
  const secret = generateBase32Secret(20);
  const otpauthUri = buildOtpAuthUri({
    email: admin.email,
    issuer: "MAISON AMBRE",
    secret,
  });
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    margin: 2,
    width: 220,
    color: { dark: "#12100d", light: "#f4ece0" },
  });

  const db = getDb();
  db.prepare("UPDATE users SET two_factor_pending_enc = ?, updated_at = ? WHERE id = ?").run(
    encryptMfaSecret(secret),
    new Date().toISOString(),
    admin.id,
  );

  sendJson(res, 200, {
    qrDataUrl,
    manualSecret: secret,
    otpauthUri,
  });
}

export async function handleVerifyAdmin2FASetup(req, res) {
  const admin = requireAdmin(req);
  const body = await parseJsonBody(req);
  const code = String(body?.code || "").trim();

  const db = getDb();
  const row = findUserById(admin.id);
  const pendingSecret = decryptMfaSecret(row?.two_factor_pending_enc);
  if (!pendingSecret) {
    throw new HttpError(400, "No pending 2FA setup found. Generate a QR setup first.");
  }

  if (!verifyTotpCode(pendingSecret, code)) {
    throw new HttpError(400, "Invalid 6-digit authenticator code. Verify device clock and retry.");
  }

  const now = new Date().toISOString();
  const recoveryCodes = generateRecoveryCodes(8);

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`
      UPDATE users
      SET two_factor_enabled = 1,
          two_factor_secret_enc = ?,
          two_factor_pending_enc = NULL,
          updated_at = ?
      WHERE id = ?
    `).run(encryptMfaSecret(pendingSecret), now, admin.id);

    db.prepare("DELETE FROM admin_recovery_codes WHERE user_id = ?").run(admin.id);
    const ins = db.prepare(`
      INSERT INTO admin_recovery_codes (id, user_id, code_hash, used_at, created_at)
      VALUES (?, ?, ?, NULL, ?)
    `);
    for (const rc of recoveryCodes) {
      ins.run(`rc-${crypto.randomUUID()}`, admin.id, sha256Hex(rc), now);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  recordSecurityEvent({
    eventType: "2FA_ENABLED",
    userId: admin.id,
    email: admin.email,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
    portal: "admin",
  });

  sendJson(res, 200, { enabled: true, recoveryCodes });
}

export async function handleDisableAdmin2FA(req, res) {
  const admin = requireAdmin(req);
  const body = await parseJsonBody(req);
  const password = String(body?.password || "");
  const code = String(body?.code || "").trim().toUpperCase();

  const row = findUserById(admin.id);
  if (!row || !verifyPasswordHash(password, row.password_hash)) {
    throw new HttpError(401, "Current password verification failed.");
  }

  const secret = decryptMfaSecret(row.two_factor_secret_enc);
  const db = getDb();
  let codeValid = secret ? verifyTotpCode(secret, code) : false;
  if (!codeValid) {
    const rec = db
      .prepare("SELECT id FROM admin_recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL")
      .get(admin.id, sha256Hex(code));
    if (rec) codeValid = true;
  }

  if (!codeValid) {
    throw new HttpError(401, "Valid 2FA authenticator or recovery code required to disable.");
  }

  db.prepare(`
    UPDATE users
    SET two_factor_enabled = 0,
        two_factor_secret_enc = NULL,
        two_factor_pending_enc = NULL,
        updated_at = ?
    WHERE id = ?
  `).run(new Date().toISOString(), admin.id);
  db.prepare("DELETE FROM admin_recovery_codes WHERE user_id = ?").run(admin.id);

  recordSecurityEvent({
    eventType: "2FA_DISABLED",
    userId: admin.id,
    email: admin.email,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
    portal: "admin",
  });

  sendJson(res, 200, { enabled: false });
}
