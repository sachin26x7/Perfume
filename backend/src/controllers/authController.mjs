import { env } from "../config/env.mjs";
import {
  appendSetCookie,
  buildCookie,
  getAdminSession,
  getCustomerSession,
  parseCookies,
  resolveSessionIdFromToken,
} from "../middleware/auth.mjs";
import { issueCsrfToken } from "../middleware/csrf.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { enforceRateLimit } from "../middleware/rateLimit.mjs";
import {
  loginWithRole,
  logoutBySessionId,
  registerCustomer,
  requestPasswordReset,
  resetPasswordWithToken,
  rotateRefreshSession,
  verifyAdminTwoFactorLogin,
} from "../services/authService.mjs";
import { getClientIp } from "../services/securityService.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import {
  validateForgotPassword,
  validateLogin,
  validateRegister,
  validateResetPassword,
} from "../validators/authValidator.mjs";

function setRoleAuthCookies(res, { role, accessToken, refreshToken, rememberMe, ttlSeconds }, req = null) {
  const accessName = role === "ADMIN" ? env.adminCookieName : env.customerCookieName;
  const refreshName = role === "ADMIN" ? env.adminRefreshCookieName : env.customerRefreshCookieName;
  const maxAge = rememberMe ? ttlSeconds : null;
  appendSetCookie(res, buildCookie(accessName, accessToken, maxAge, req));
  appendSetCookie(res, buildCookie(refreshName, refreshToken, maxAge, req));
}

function clearRoleAuthCookies(res, role, req = null) {
  const accessName = role === "ADMIN" ? env.adminCookieName : env.customerCookieName;
  const refreshName = role === "ADMIN" ? env.adminRefreshCookieName : env.customerRefreshCookieName;
  appendSetCookie(res, buildCookie(accessName, "", 0, req));
  appendSetCookie(res, buildCookie(refreshName, "", 0, req));
}

export async function handleGetCsrfToken(req, res) {
  const csrfToken = issueCsrfToken(req, res);
  sendJson(res, 200, { csrfToken });
}

export async function handleCustomerRegister(req, res) {
  enforceRateLimit(req, "customer-register");
  const body = await parseJsonBody(req);
  const input = validateRegister(body);
  const result = registerCustomer({
    ...input,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
  });

  setRoleAuthCookies(res, {
    role: "USER",
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    rememberMe: true,
    ttlSeconds: result.session.ttlSeconds,
  }, req);
  sendJson(res, 201, { user: result.user });
}

export async function handleCustomerLogin(req, res) {
  enforceRateLimit(req, "customer-login");
  const body = await parseJsonBody(req);
  const { email, password, rememberMe } = validateLogin(body);
  const result = await loginWithRole({
    email,
    password,
    requiredRole: "USER",
    rememberMe,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
  });

  setRoleAuthCookies(res, {
    role: "USER",
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    rememberMe,
    ttlSeconds: result.session.ttlSeconds,
  }, req);
  sendJson(res, 200, { user: result.user });
}

export async function handleCustomerRefresh(req, res) {
  const cookies = parseCookies(req);
  const refreshToken = cookies[env.customerRefreshCookieName];
  try {
    const rotated = rotateRefreshSession({
      refreshToken,
      expectedRole: "USER",
      ipAddress: getClientIp(req),
      userAgent: String(req.headers["user-agent"] || ""),
    });
    setRoleAuthCookies(res, {
      role: "USER",
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      rememberMe: rotated.rememberMe,
      ttlSeconds: rotated.refreshTtlSeconds,
    }, req);
    sendJson(res, 200, { authenticated: true, user: rotated.user });
  } catch (err) {
    clearRoleAuthCookies(res, "USER", req);
    throw err;
  }
}

export async function handleCustomerLogout(req, res) {
  const cookies = parseCookies(req);
  const sessionId =
    resolveSessionIdFromToken(cookies[env.customerCookieName], "USER", "access") ||
    resolveSessionIdFromToken(cookies[env.customerRefreshCookieName], "USER", "refresh");
  if (sessionId) logoutBySessionId(sessionId);

  clearRoleAuthCookies(res, "USER", req);
  sendJson(res, 200, { ok: true });
}

export async function handleCustomerMe(req, res) {
  const user = getCustomerSession(req);
  sendJson(res, 200, { authenticated: Boolean(user), user: user || null });
}

export async function handleForgotPassword(req, res) {
  enforceRateLimit(req, "customer-forgot");
  const body = await parseJsonBody(req);
  const { email } = validateForgotPassword(body);
  const result = requestPasswordReset(email);
  sendJson(res, 200, result);
}

export async function handleResetPassword(req, res) {
  enforceRateLimit(req, "customer-reset");
  const body = await parseJsonBody(req);
  const { token, password } = validateResetPassword(body);
  const result = resetPasswordWithToken({ token, newPassword: password });
  sendJson(res, 200, result);
}

export async function handleAdminLogin(req, res) {
  enforceRateLimit(req, "admin-login");
  const body = await parseJsonBody(req);
  const { email, password, rememberMe } = validateLogin(body);
  const result = await loginWithRole({
    email,
    password,
    requiredRole: "ADMIN",
    rememberMe,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
  });

  if (result.requires2FA) {
    sendJson(res, 200, { requires2FA: true, challengeToken: result.challengeToken });
    return;
  }

  setRoleAuthCookies(res, {
    role: "ADMIN",
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    rememberMe,
    ttlSeconds: result.session.ttlSeconds,
  }, req);
  sendJson(res, 200, { requires2FA: false, admin: result.user });
}

export async function handleAdminVerify2FA(req, res) {
  enforceRateLimit(req, "admin-2fa");
  const body = await parseJsonBody(req);
  const result = verifyAdminTwoFactorLogin({
    challengeToken: body?.challengeToken,
    code: body?.code,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
  });

  setRoleAuthCookies(res, {
    role: "ADMIN",
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    rememberMe: result.rememberMe,
    ttlSeconds: result.session.ttlSeconds,
  }, req);
  sendJson(res, 200, { admin: result.user });
}

export async function handleAdminRefresh(req, res) {
  const cookies = parseCookies(req);
  const refreshToken = cookies[env.adminRefreshCookieName];
  try {
    const rotated = rotateRefreshSession({
      refreshToken,
      expectedRole: "ADMIN",
      ipAddress: getClientIp(req),
      userAgent: String(req.headers["user-agent"] || ""),
    });
    setRoleAuthCookies(res, {
      role: "ADMIN",
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      rememberMe: rotated.rememberMe,
      ttlSeconds: rotated.refreshTtlSeconds,
    }, req);
    sendJson(res, 200, { authenticated: true, admin: rotated.user });
  } catch (err) {
    clearRoleAuthCookies(res, "ADMIN", req);
    throw err;
  }
}

export async function handleAdminLogout(req, res) {
  const cookies = parseCookies(req);
  const sessionId =
    resolveSessionIdFromToken(cookies[env.adminCookieName], "ADMIN", "access") ||
    resolveSessionIdFromToken(cookies[env.adminRefreshCookieName], "ADMIN", "refresh");
  if (sessionId) logoutBySessionId(sessionId);

  clearRoleAuthCookies(res, "ADMIN", req);
  sendJson(res, 200, { ok: true });
}

export async function handleAdminMe(req, res) {
  const admin = getAdminSession(req);
  if (!admin) {
    sendJson(res, 401, { authenticated: false, admin: null });
    return;
  }
  sendJson(res, 200, { authenticated: true, admin });
}
