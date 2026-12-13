import crypto from "node:crypto";
import { env, isTrustedOrigin } from "../config/env.mjs";
import { appendSetCookie, buildCookie, parseCookies } from "./auth.mjs";
import { timingSafeEqualStr } from "../utils/crypto.mjs";
import { HttpError } from "../utils/httpError.mjs";

function signCsrfNonce(nonce, secretKey) {
  return crypto
    .createHmac("sha256", env.csrfSecret)
    .update(`${nonce}:${secretKey}`)
    .digest("hex");
}

export function issueCsrfToken(req, res) {
  const cookies = parseCookies(req);
  let csrfSecretKey = cookies[env.csrfCookieName];
  if (!csrfSecretKey || csrfSecretKey.length < 16) {
    csrfSecretKey = crypto.randomBytes(24).toString("hex");
    appendSetCookie(
      res,
      buildCookie(env.csrfCookieName, csrfSecretKey, 60 * 60 * 24 * 7, req),
    );
  }
  const nonce = crypto.randomBytes(16).toString("hex");
  const sig = signCsrfNonce(nonce, csrfSecretKey);
  return `${nonce}.${sig}`;
}

export function isTrustedOriginHeader(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin non-browser or server-to-server call without Origin header
  return isTrustedOrigin(origin);
}

export function verifyCsrfIfCookieAuthenticated(req) {
  const method = (req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  if (!isTrustedOriginHeader(req)) {
    throw new HttpError(403, "Cross-origin request rejected by origin policy.");
  }

  const cookies = parseCookies(req);
  const hasSessionCookie = Boolean(
    cookies[env.adminCookieName] ||
      cookies[env.adminRefreshCookieName] ||
      cookies[env.customerCookieName] ||
      cookies[env.customerRefreshCookieName],
  );

  // Only enforce double-submit CSRF token when cookie-authenticated session exists
  if (!hasSessionCookie) return;

  const csrfSecretKey = cookies[env.csrfCookieName];
  const headerToken = String(req.headers["x-csrf-token"] || "");
  if (!csrfSecretKey || !headerToken || !headerToken.includes(".")) {
    throw new HttpError(403, "Missing or invalid CSRF security token.");
  }

  const [nonce, sig] = headerToken.split(".");
  if (!nonce || !sig) {
    throw new HttpError(403, "Invalid CSRF token format.");
  }

  const expectedSig = signCsrfNonce(nonce, csrfSecretKey);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    throw new HttpError(403, "CSRF token verification failed.");
  }
}
