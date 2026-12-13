import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { env } from "../config/env.mjs";
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  createSession,
  deleteSession,
  deleteUserSessions,
  updateSessionRefreshHash,
  verifySessionRefreshHash,
} from "../models/sessionModel.mjs";
import {
  createUser,
  findUserByEmail,
  findUserById,
  mapUserRow,
  updateUserPassword,
} from "../models/userModel.mjs";
import {
  hashPassword,
  randomToken,
  sha256Hex,
  signAuthJwt,
  timingSafeEqualStr,
  verifyAuthJwt,
  verifyPasswordHash,
} from "../utils/crypto.mjs";
import { HttpError } from "../utils/httpError.mjs";
import { decryptMfaSecret, verifyTotpCode } from "../utils/totp.mjs";
import {
  checkBruteForceGuard,
  clearFailedAttempts,
  recordFailedAttempt,
  recordSecurityEvent,
} from "./securityService.mjs";

function issueSessionTokens({ userId, role, ttlMs, rememberMe, ipAddress, userAgent }) {
  const refreshJti = randomToken(24);
  const ttlSeconds = Math.floor(ttlMs / 1000);
  const placeholderSession = createSession(userId, role, ttlMs, {
    refreshTokenHash: null,
    ipAddress,
    userAgent,
  });

  const refreshToken = signAuthJwt(
    {
      sub: userId,
      sid: placeholderSession.id,
      role,
      jti: refreshJti,
      rem: Boolean(rememberMe),
      type: "refresh",
    },
    ttlSeconds,
  );
  updateSessionRefreshHash(placeholderSession.id, sha256Hex(refreshToken));

  const accessToken = signAuthJwt(
    { sub: userId, sid: placeholderSession.id, role, type: "access" },
    env.accessTokenTtlSeconds,
  );

  return {
    session: placeholderSession,
    accessToken,
    refreshToken,
    rememberMe: Boolean(rememberMe),
  };
}

export function registerCustomer({ email, password, name, phone, ipAddress = "", userAgent = "" }) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = findUserByEmail(cleanEmail);
  if (existing || cleanEmail === env.defaultAdminEmail) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const user = createUser({
    id: `usr-${crypto.randomUUID()}`,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    name,
    phone,
    role: "USER",
  });

  const tokens = issueSessionTokens({
    userId: user.id,
    role: "USER",
    ttlMs: env.sessionTtlMs,
    rememberMe: false,
    ipAddress,
    userAgent,
  });

  recordSecurityEvent({
    eventType: "CUSTOMER_REGISTERED",
    userId: user.id,
    email: user.email,
    ipAddress,
    userAgent,
    portal: "storefront",
  });

  return { user, ...tokens };
}

export async function loginWithRole({
  email,
  password,
  requiredRole,
  rememberMe = false,
  ipAddress = "",
  userAgent = "",
}) {
  const portal = requiredRole === "ADMIN" ? "admin" : "storefront";
  const cleanEmail = email.trim().toLowerCase();

  await checkBruteForceGuard({ email: cleanEmail, ipAddress, portal });

  const userRow = findUserByEmail(cleanEmail);
  const passwordMatches = userRow ? verifyPasswordHash(password, userRow.password_hash) : false;

  if (!userRow || !passwordMatches || !userRow.is_active || userRow.role !== requiredRole) {
    const reason = !userRow
      ? "unknown_email"
      : !passwordMatches
        ? "bad_password"
        : !userRow.is_active
          ? "disabled_account"
          : "role_mismatch";
    recordFailedAttempt({ email: cleanEmail, ipAddress, userAgent, portal, reason });
    // Generic error to prevent email/role enumeration
    throw new HttpError(401, "Invalid email or password.");
  }

  clearFailedAttempts({ email: cleanEmail, ipAddress, portal });

  if (requiredRole === "ADMIN" && userRow.two_factor_enabled && userRow.two_factor_secret_enc) {
    const challengeToken = signAuthJwt(
      {
        sub: userRow.id,
        role: "ADMIN",
        rem: Boolean(rememberMe),
        type: "mfa_challenge",
      },
      300,
    );
    recordSecurityEvent({
      eventType: "2FA_CHALLENGE_ISSUED",
      userId: userRow.id,
      email: userRow.email,
      ipAddress,
      userAgent,
      portal: "admin",
    });
    return {
      requires2FA: true,
      challengeToken,
      user: null,
      accessToken: null,
      refreshToken: null,
      session: null,
    };
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
    nowIso,
    nowIso,
    userRow.id,
  );

  const ttlMs = rememberMe ? env.rememberMeTtlMs : env.sessionTtlMs;
  const tokens = issueSessionTokens({
    userId: userRow.id,
    role: requiredRole,
    ttlMs,
    rememberMe,
    ipAddress,
    userAgent,
  });

  recordSecurityEvent({
    eventType: "LOGIN_SUCCESS",
    userId: userRow.id,
    email: userRow.email,
    ipAddress,
    userAgent,
    portal,
    details: { rememberMe: Boolean(rememberMe) },
  });

  return {
    requires2FA: false,
    user: mapUserRow(userRow),
    ...tokens,
  };
}

export function verifyAdminTwoFactorLogin({
  challengeToken,
  code,
  ipAddress = "",
  userAgent = "",
}) {
  const payload = verifyAuthJwt(challengeToken);
  if (!payload || payload.type !== "mfa_challenge" || payload.role !== "ADMIN") {
    throw new HttpError(401, "Two-factor challenge expired or invalid. Please sign in again.");
  }

  const userRow = findUserById(payload.sub);
  if (!userRow || !userRow.is_active || userRow.role !== "ADMIN" || !userRow.two_factor_secret_enc) {
    throw new HttpError(401, "Administrator account unavailable.");
  }

  const plainSecret = decryptMfaSecret(userRow.two_factor_secret_enc);
  const cleanCode = String(code || "").trim().toUpperCase();
  let verified = false;
  let method = "totp";

  if (/^\d{6}$/.test(cleanCode) && plainSecret) {
    verified = verifyTotpCode(plainSecret, cleanCode);
  }

  if (!verified) {
    const db = getDb();
    const codeHash = sha256Hex(cleanCode);
    const recRow = db
      .prepare("SELECT id FROM admin_recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL")
      .get(userRow.id, codeHash);
    if (recRow) {
      db.prepare("UPDATE admin_recovery_codes SET used_at = ? WHERE id = ?").run(
        new Date().toISOString(),
        recRow.id,
      );
      verified = true;
      method = "recovery_code";
    }
  }

  if (!verified) {
    recordSecurityEvent({
      eventType: "2FA_FAILED",
      userId: userRow.id,
      email: userRow.email,
      ipAddress,
      userAgent,
      portal: "admin",
    });
    throw new HttpError(401, "Invalid two-factor verification or recovery code.");
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
    nowIso,
    nowIso,
    userRow.id,
  );

  const rememberMe = Boolean(payload.rem);
  const ttlMs = rememberMe ? env.rememberMeTtlMs : env.sessionTtlMs;
  const tokens = issueSessionTokens({
    userId: userRow.id,
    role: "ADMIN",
    ttlMs,
    rememberMe,
    ipAddress,
    userAgent,
  });

  recordSecurityEvent({
    eventType: "LOGIN_SUCCESS",
    userId: userRow.id,
    email: userRow.email,
    ipAddress,
    userAgent,
    portal: "admin",
    details: { method },
  });

  return { user: mapUserRow(userRow), ...tokens };
}

export function rotateRefreshSession({ refreshToken, expectedRole, ipAddress = "", userAgent = "" }) {
  const payload = verifyAuthJwt(refreshToken);
  if (!payload || payload.type !== "refresh" || payload.role !== expectedRole || !payload.sid) {
    throw new HttpError(401, "Session expired. Please sign in again.");
  }

  const check = verifySessionRefreshHash(payload.sid, refreshToken);
  if (check.status === "reuse_detected") {
    recordSecurityEvent({
      eventType: "REFRESH_REUSE_DETECTED",
      userId: check.userId,
      email: check.email,
      ipAddress,
      userAgent,
      portal: expectedRole === "ADMIN" ? "admin" : "storefront",
    });
    throw new HttpError(401, "Session invalidated due to token reuse detection.");
  }
  if (check.status !== "valid") {
    throw new HttpError(401, "Session expired. Please sign in again.");
  }

  const remainingSeconds = Math.max(
    60,
    Math.floor((check.session.expiresAt - Date.now()) / 1000),
  );
  const nextRefreshToken = signAuthJwt(
    {
      sub: check.session.id,
      sid: check.session.sessionId,
      role: expectedRole,
      jti: randomToken(24),
      rem: Boolean(payload.rem),
      type: "refresh",
    },
    remainingSeconds,
  );

  updateSessionRefreshHash(check.session.sessionId, sha256Hex(nextRefreshToken));

  const nextAccessToken = signAuthJwt(
    { sub: check.session.id, sid: check.session.sessionId, role: expectedRole, type: "access" },
    env.accessTokenTtlSeconds,
  );

  return {
    user: check.session,
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    rememberMe: Boolean(payload.rem),
    refreshTtlSeconds: remainingSeconds,
  };
}

export function logoutBySessionId(sessionId) {
  deleteSession(sessionId);
}

export function requestPasswordReset(email) {
  const userRow = findUserByEmail(email);
  if (!userRow || userRow.role !== "USER") {
    return {
      accepted: true,
      message: "If an account exists for that email, reset instructions have been prepared.",
    };
  }

  const rawToken = randomToken(24);
  createPasswordResetToken(userRow.id, rawToken);

  return {
    accepted: true,
    message: "If an account exists for that email, reset instructions have been prepared.",
    ...(env.exposeDevResetToken ? { devResetToken: rawToken } : {}),
  };
}

export function resetPasswordWithToken({ token, newPassword }) {
  const userId = consumePasswordResetToken(token);
  if (!userId) {
    throw new HttpError(400, "Reset token is invalid or has expired.");
  }
  updateUserPassword(userId, hashPassword(newPassword));
  deleteUserSessions(userId);
  return { reset: true };
}
