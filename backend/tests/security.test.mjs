import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_ROOT = path.join(__dirname, `.tmp-sec-${Date.now()}`);
process.env.NODE_ENV = "test";
process.env.DB_PATH = path.join(TEST_ROOT, "sec.db");
process.env.UPLOAD_DIR = path.join(TEST_ROOT, "uploads");
process.env.PUBLIC_BACKEND_URL = "http://127.0.0.1:4098";
process.env.FRONTEND_ORIGIN = "http://localhost:3000";
process.env.JWT_SECRET = "security-test-suite-ephemeral-secret";

const { createAppServer } = await import("../src/server.mjs");
const { getDb, closeDb } = await import("../src/config/db.mjs");
const { hashPassword, signAuthJwt } = await import("../src/utils/crypto.mjs");
const { generateTotpCode } = await import("../src/utils/totp.mjs");

let server;
let baseUrl;
const ADMIN_EMAIL = "sec.admin@maison-ambre.local";
const ADMIN_PASS = "SecAdminStrong!2026";
const USER_EMAIL = "sec.user@example.com";
const USER_PASS = "SecUserStrong!2026";

function extractCookieJar(setCookieHeader, jar = {}) {
  const arr = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const item of arr) {
    const kv = item.split(";")[0];
    const eq = kv.indexOf("=");
    if (eq > 0) {
      const k = kv.slice(0, eq).trim();
      const v = kv.slice(eq + 1).trim();
      if (!v) delete jar[k];
      else jar[k] = v;
    }
  }
  return jar;
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function getCsrf(jar) {
  const r = await fetch(`${baseUrl}/api/auth/csrf`, {
    headers: { Origin: "http://localhost:3000", ...(jar ? { Cookie: cookieHeader(jar) } : {}) },
  });
  extractCookieJar(typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [], jar);
  const d = await r.json();
  return d.csrfToken;
}

async function api(routePath, { method = "GET", body, jar = {}, withCsrf = true, origin = "http://localhost:3000" } = {}) {
  const nextJar = { ...jar };
  const headers = {};
  if (origin) headers.Origin = origin;
  if (withCsrf && method !== "GET" && Object.keys(nextJar).length > 0) {
    headers["X-CSRF-Token"] = await getCsrf(nextJar);
  }
  if (Object.keys(nextJar).length > 0) headers.Cookie = cookieHeader(nextJar);
  if (body) headers["Content-Type"] = "application/json";

  const res = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  extractCookieJar(typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [], nextJar);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data, jar: nextJar };
}

before(async () => {
  fs.mkdirSync(TEST_ROOT, { recursive: true });
  server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 'Security Admin', '', 'ADMIN', 1, ?, ?)
  `).run("adm-sec-1", ADMIN_EMAIL, hashPassword(ADMIN_PASS), now, now);
});

after(async () => {
  if (server) await new Promise((r) => server.close(() => r()));
  closeDb();
  fs.rmSync(TEST_ROOT, { recursive: true, force: true });
});

describe("Phase 7 Defense-in-Depth Security Tests", () => {
  it("sets strict security headers and blocks untrusted wildcard credentials", async () => {
    const r = await api("/api/health", { origin: "https://evil-attacker.example" });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.ok(r.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
  });

  it("blocks unauthenticated and customer access to admin APIs & security endpoints", async () => {
    const unauth = await api("/api/admin/security");
    assert.equal(unauth.status, 401);

    const reg = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Normal Client", email: USER_EMAIL, password: USER_PASS, confirmPassword: USER_PASS },
    });
    assert.equal(reg.status, 201);
    const userJar = reg.jar;

    assert.equal((await api("/api/admin/overview", { jar: userJar })).status, 403);
    assert.equal((await api("/api/admin/security", { jar: userJar })).status, 403);
    assert.equal(
      (await api("/api/admin/security/2fa/setup", { method: "POST", jar: userJar })).status,
      403,
    );

    // Reject public role manipulation
    const esc = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Hacker", email: "hack@example.com", password: USER_PASS, role: "ADMIN" },
    });
    assert.equal(esc.status, 403);
  });

  it("enforces CSRF protection on cookie-authenticated mutations", async () => {
    const login = await api("/api/auth/login", {
      method: "POST",
      body: { email: USER_EMAIL, password: USER_PASS },
    });
    assert.equal(login.status, 200);

    // Missing CSRF token with active session cookie must return 403
    const noCsrf = await api("/api/account/profile", {
      method: "PATCH",
      jar: login.jar,
      withCsrf: false,
      body: { name: "CSRF Blocked" },
    });
    assert.equal(noCsrf.status, 403);

    // With CSRF token succeeds
    const withCsrf = await api("/api/account/profile", {
      method: "PATCH",
      jar: login.jar,
      withCsrf: true,
      body: { name: "Client Verified" },
    });
    assert.equal(withCsrf.status, 200);
  });

  it("rotates refresh tokens, detects token reuse, and rejects expired JWTs", async () => {
    const login = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS, rememberMe: true },
    });
    assert.equal(login.status, 200);
    assert.ok(login.jar.maison_admin_session);
    assert.ok(login.jar.maison_admin_refresh);

    const oldRefreshJar = { ...login.jar };

    // Expired access JWT rejected by protected endpoint
    const expiredJwt = signAuthJwt(
      { sub: "adm-sec-1", sid: "fake", role: "ADMIN", type: "access" },
      -10,
    );
    const expRes = await api("/api/admin/overview", {
      jar: { maison_admin_session: expiredJwt },
    });
    assert.equal(expRes.status, 401);

    // Refresh rotates refresh token cleanly
    const refreshed = await api("/api/admin/auth/refresh", {
      method: "POST",
      jar: login.jar,
    });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.jar.maison_admin_refresh, oldRefreshJar.maison_admin_refresh);

    // Replay of OLD rotated refresh token triggers reuse detection & revokes session
    const replay = await api("/api/admin/auth/refresh", {
      method: "POST",
      jar: oldRefreshJar,
    });
    assert.equal(replay.status, 401);

    // The newly rotated session is now revoked as well
    const afterReuse = await api("/api/admin/overview", { jar: refreshed.jar });
    assert.equal(afterReuse.status, 401);
  });

  it("enforces full TOTP 2FA setup, login challenge, recovery code, session revocation & disabled admin block", async () => {
    const session1 = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
    });
    const session2 = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
    });
    assert.equal(session1.status, 200);
    assert.equal(session2.status, 200);

    // Revoke other sessions
    const rev = await api("/api/admin/security/sessions/revoke-others", {
      method: "POST",
      jar: session2.jar,
    });
    assert.equal(rev.status, 200);
    assert.equal((await api("/api/admin/overview", { jar: session1.jar })).status, 401);

    // Setup 2FA
    const setup = await api("/api/admin/security/2fa/setup", {
      method: "POST",
      jar: session2.jar,
    });
    assert.equal(setup.status, 200);
    assert.ok(setup.data.qrDataUrl.startsWith("data:image/png;base64,"));
    const totpCode = generateTotpCode(setup.data.manualSecret);

    const confirm = await api("/api/admin/security/2fa/verify-setup", {
      method: "POST",
      jar: session2.jar,
      body: { code: totpCode },
    });
    assert.equal(confirm.status, 200);
    assert.equal(confirm.data.enabled, true);
    assert.equal(confirm.data.recoveryCodes.length, 8);

    // Admin login now requires 2FA challenge before issuing cookies
    const step1 = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
    });
    assert.equal(step1.status, 200);
    assert.equal(step1.data.requires2FA, true);
    assert.ok(step1.data.challengeToken);

    // Complete 2FA using single-use recovery code
    const step2 = await api("/api/admin/auth/verify-2fa", {
      method: "POST",
      body: { challengeToken: step1.data.challengeToken, code: confirm.data.recoveryCodes[0] },
    });
    assert.equal(step2.status, 200);
    assert.ok(step2.jar.maison_admin_session);

    // Reusing same single-use recovery code fails
    const step1b = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
    });
    const replayRec = await api("/api/admin/auth/verify-2fa", {
      method: "POST",
      body: { challengeToken: step1b.data.challengeToken, code: confirm.data.recoveryCodes[0] },
    });
    assert.equal(replayRec.status, 401);

    // Disabled administrator cannot access endpoints even with active cookie
    getDb().prepare("UPDATE users SET is_active = 0 WHERE email = ?").run(ADMIN_EMAIL);
    assert.equal((await api("/api/admin/overview", { jar: step2.jar })).status, 401);
    getDb().prepare("UPDATE users SET is_active = 1 WHERE email = ?").run(ADMIN_EMAIL);

    // Disable 2FA cleanly
    const disableRes = await api("/api/admin/security/2fa/disable", {
      method: "POST",
      jar: step2.jar,
      body: { password: ADMIN_PASS, code: confirm.data.recoveryCodes[1] },
    });
    assert.equal(disableRes.status, 200);
    assert.equal(disableRes.data.enabled, false);
  });

  it("enforces brute-force lockout after 5 failed attempts with generic errors", async () => {
    const targetEmail = "lockout.admin@maison-ambre.local";
    for (let i = 0; i < 5; i++) {
      const bad = await api("/api/admin/auth/login", {
        method: "POST",
        body: { email: targetEmail, password: `WrongPass${i}!` },
      });
      assert.equal(bad.status, 401);
      assert.equal(bad.data.error, "Invalid email or password.");
    }

    const locked = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: targetEmail, password: ADMIN_PASS },
    });
    assert.equal(locked.status, 429);
    assert.ok(locked.headers.get("retry-after"));
  });

  it("allows private LAN dev origins with credentials while blocking untrusted origins", async () => {
    const lanOrigin = "http://172.16.67.252:3000";
    const lanPreflight = await fetch(`${baseUrl}/api/products`, {
      method: "OPTIONS",
      headers: { Origin: lanOrigin },
    });
    assert.equal(lanPreflight.status, 204);
    assert.equal(lanPreflight.headers.get("access-control-allow-origin"), lanOrigin);
    assert.equal(lanPreflight.headers.get("access-control-allow-credentials"), "true");

    const evilOrigin = "https://evil-attacker.example";
    const evilPreflight = await fetch(`${baseUrl}/api/products`, {
      method: "OPTIONS",
      headers: { Origin: evilOrigin },
    });
    assert.equal(evilPreflight.headers.get("access-control-allow-origin"), null);

    const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: { Origin: lanOrigin },
    });
    const csrfJson = await csrfRes.json();
    const csrfCookies = extractCookieJar(csrfRes.headers.getSetCookie());

    const evilPost = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        Origin: evilOrigin,
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfJson.csrfToken,
        Cookie: Object.entries(csrfCookies)
          .map(([k, v]) => `${k}=${v}`)
          .join("; "),
      },
      body: JSON.stringify({ email: USER_EMAIL, password: USER_PASS }),
    });
    assert.equal(evilPost.status, 403);
  });

  it("marks cookies Secure behind x-forwarded-proto=https and normalizes trailing slashes on trusted origins", async () => {
    const csrfHttps = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: {
        "x-forwarded-proto": "https",
        Origin: "http://localhost:3000/",
      },
    });
    assert.equal(csrfHttps.status, 200);
    const setCookies = csrfHttps.headers.getSetCookie();
    assert.ok(setCookies.length >= 1);
    for (const sc of setCookies) {
      assert.match(sc, /HttpOnly/i);
      assert.match(sc, /SameSite=Lax/i);
      assert.match(sc, /Secure/i);
    }
  });

  it("blocks guest orders/payments (401), merges cart cleanly, isolates orders, and verifies payment confirmation", async () => {
    // 1. Guest trying direct order API -> 401
    const guestOrder = await api("/api/orders", {
      method: "POST",
      body: {
        customerName: "Guest User",
        customerEmail: "guest@example.com",
        shippingAddress: "10 Rue Royale, Paris",
        items: [{ productId: "dior-sauvage", size: 100, quantity: 1 }],
      },
    });
    assert.equal(guestOrder.status, 401);

    // 2. Guest trying payment APIs or cart sync -> 401
    assert.equal(
      (await api("/api/payments/initiate", { method: "POST", body: { orderId: "ord-x" } })).status,
      401,
    );
    assert.equal(
      (await api("/api/payments/confirm", { method: "POST", body: { orderId: "ord-x", paymentIntentId: "pi-x" } })).status,
      401,
    );
    assert.equal((await api("/api/account/cart")).status, 401);

    // 3. Expired customer JWT -> 401 on order/cart endpoints
    const expiredCustJwt = signAuthJwt(
      { sub: "usr-sec-1", sid: "fake-cust", role: "USER", type: "access" },
      -10,
    );
    assert.equal(
      (
        await api("/api/orders", {
          method: "POST",
          jar: { maison_user_session: expiredCustJwt },
          body: {
            customerName: "Expired",
            customerEmail: USER_EMAIL,
            shippingAddress: "10 Rue Royale, Paris",
            items: [{ productId: "dior-sauvage", size: 100, quantity: 1 }],
          },
        })
      ).status,
      401,
    );

    // 4. Customer A logs in & merges guest cart (dedupes & computes authoritative backend pricing)
    const loginA = await api("/api/auth/login", {
      method: "POST",
      body: { email: USER_EMAIL, password: USER_PASS },
    });
    assert.equal(loginA.status, 200);

    const mergeRes = await api("/api/account/cart/merge", {
      method: "POST",
      jar: loginA.jar,
      body: {
        items: [
          { productId: "dior-sauvage", size: 100, quantity: 1 },
          { productId: "dior-sauvage", size: 100, quantity: 2 },
          { productId: "chanel-no5", size: 100, quantity: 1 },
        ],
      },
    });
    assert.equal(mergeRes.status, 200);
    assert.equal(mergeRes.data.items.length, 2);
    assert.equal(mergeRes.data.count, 4);

    // 5. Logged-in Customer A places deferred-payment order, initiates payment, and verifies failed outcome does NOT mark paid
    const pendingOrderRes = await api("/api/orders", {
      method: "POST",
      jar: loginA.jar,
      body: {
        customerName: "Camille Verified",
        customerEmail: "spoofed@evil.com", // backend must ignore spoofed email & use verified USER_EMAIL
        shippingAddress: "18 Place Vendome, Paris",
        paymentMethod: "card",
        deferPayment: true,
        items: [{ productId: "dior-sauvage", size: 100, quantity: 1 }],
      },
    });
    assert.equal(pendingOrderRes.status, 201);
    assert.equal(pendingOrderRes.data.order.customerEmail, USER_EMAIL);
    assert.equal(pendingOrderRes.data.order.paymentStatus, "pending");

    const orderId = pendingOrderRes.data.order.id;

    // Customer B registers and attempts to access or pay Customer A's order -> 403
    const regB = await api("/api/auth/register", {
      method: "POST",
      body: {
        name: "Other Client",
        email: "other.client@example.com",
        password: "OtherPassword!9",
        confirmPassword: "OtherPassword!9",
      },
    });
    assert.equal(regB.status, 201);
    assert.equal((await api(`/api/account/orders/${orderId}`, { jar: regB.jar })).status, 403);
    assert.equal(
      (await api("/api/payments/initiate", { method: "POST", jar: regB.jar, body: { orderId, paymentMethod: "card" } })).status,
      403,
    );

    // Initiate & fail payment -> 402, order stays unpaid ('failed')
    const initFail = await api("/api/payments/initiate", {
      method: "POST",
      jar: loginA.jar,
      body: { orderId, paymentMethod: "card" },
    });
    assert.equal(initFail.status, 200);
    const failedConfirm = await api("/api/payments/confirm", {
      method: "POST",
      jar: loginA.jar,
      body: {
        orderId,
        paymentIntentId: initFail.data.payment.paymentIntentId,
        simulateOutcome: "failed",
      },
    });
    assert.equal(failedConfirm.status, 402);

    const afterFail = await api(`/api/account/orders/${orderId}`, { jar: loginA.jar });
    assert.equal(afterFail.status, 200);
    assert.equal(afterFail.data.order.paymentStatus, "failed");

    // Re-initiate & confirm payment cleanly -> 200, order marked 'paid', saved cart cleared
    const initOk = await api("/api/payments/initiate", {
      method: "POST",
      jar: loginA.jar,
      body: { orderId, paymentMethod: "apple_pay" },
    });
    assert.equal(initOk.status, 200);
    const okConfirm = await api("/api/payments/confirm", {
      method: "POST",
      jar: loginA.jar,
      body: {
        orderId,
        paymentIntentId: initOk.data.payment.paymentIntentId,
      },
    });
    assert.equal(okConfirm.status, 200);
    assert.equal(okConfirm.data.order.paymentStatus, "paid");

    const cartAfterPay = await api("/api/account/cart", { jar: loginA.jar });
    assert.equal(cartAfterPay.status, 200);
    assert.equal(cartAfterPay.data.items.length, 0);
  });
});
