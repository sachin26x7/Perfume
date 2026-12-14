import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_ROOT = path.join(__dirname, `.tmp-test-${Date.now()}`);
process.env.NODE_ENV = "test";
process.env.DB_PATH = path.join(TEST_ROOT, "test.db");
process.env.UPLOAD_DIR = path.join(TEST_ROOT, "uploads");
process.env.PUBLIC_BACKEND_URL = "http://127.0.0.1:4099";
process.env.FRONTEND_ORIGIN = "http://localhost:3000";

const { createAppServer } = await import("../src/server.mjs");
const { getDb, closeDb } = await import("../src/config/db.mjs");
const { hashPassword } = await import("../src/utils/crypto.mjs");

let server;
let baseUrl;
const ADMIN_EMAIL = "director.qa@maison-ambre.local";
const ADMIN_PASS = "AtelierSecret!2026";
const USER_EMAIL = "camille.qa@client.local";
const USER_PASS = "VelvetScent!2026";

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

async function ensureTestCsrf(jar) {
  const r = await fetch(`${baseUrl}/api/auth/csrf`, {
    method: "GET",
    headers: { Origin: "http://localhost:3000", ...(jar ? { Cookie: cookieHeader(jar) } : {}) },
  });
  const raw = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [];
  extractCookieJar(raw, jar);
  const d = await r.json();
  return d.csrfToken;
}

async function req(routePath, { method = "GET", body, jar, origin = "http://localhost:3000" } = {}) {
  const nextJar = jar ? { ...jar } : {};
  const headers = { Origin: origin };
  if (method !== "GET" && method !== "HEAD" && Object.keys(nextJar).length > 0) {
    headers["X-CSRF-Token"] = await ensureTestCsrf(nextJar);
  }
  if (Object.keys(nextJar).length > 0) headers.Cookie = cookieHeader(nextJar);
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });

  const rawCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  extractCookieJar(rawCookies, nextJar);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data, jar: nextJar };
}

before(async () => {
  fs.mkdirSync(TEST_ROOT, { recursive: true });
  server = createAppServer();
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  // Provision isolated test admin inside SQLite
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 'QA Director', '', 'ADMIN', 1, ?, ?)
  `).run(`adm-${crypto.randomUUID()}`, ADMIN_EMAIL, hashPassword(ADMIN_PASS), now, now);
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(() => resolve()));
  }
  closeDb();
  fs.rmSync(TEST_ROOT, { recursive: true, force: true });
});

describe("MAISON AMBRE Separated Backend RBAC, 3D Assets, Pricing & Orders", () => {
  let customerJar = {};
  let adminJar = {};
  let createdProductId = "";

  it("enforces CORS credentials headers for allowed frontend origin", async () => {
    const res = await req("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(res.headers.get("access-control-allow-credentials"), "true");
    assert.equal(res.data.ok, true);
  });

  it("prevents public registration privilege escalation and registers customer as USER", async () => {
    const escalated = await req("/api/auth/register", {
      method: "POST",
      body: { email: USER_EMAIL, password: USER_PASS, name: "Camille", role: "ADMIN" },
    });
    assert.equal(escalated.status, 403);

    const mismatchRes = await req("/api/auth/register", {
      method: "POST",
      body: {
        email: USER_EMAIL,
        password: USER_PASS,
        confirmPassword: "DifferentPassword!1",
        name: "Camille Laurent",
      },
    });
    assert.equal(mismatchRes.status, 400);

    const registered = await req("/api/auth/register", {
      method: "POST",
      body: {
        email: USER_EMAIL,
        password: USER_PASS,
        confirmPassword: USER_PASS,
        name: "Camille Laurent",
        phone: "+33600000001",
      },
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.user.role, "USER");
    customerJar = registered.jar;
    assert.ok(customerJar.maison_user_session);

    // Verify stored user hash uses bcrypt ($2b$/$2a$)
    const storedUser = getDb().prepare("SELECT password_hash FROM users WHERE email = ?").get(USER_EMAIL);
    assert.ok(storedUser.password_hash.startsWith("$2a$") || storedUser.password_hash.startsWith("$2b$"));

    // Reject forged/tampered JWT cookie
    const tamperedMe = await req("/api/auth/me", {
      jar: { maison_user_session: `${customerJar.maison_user_session}tampered` },
    });
    assert.equal(tamperedMe.data.authenticated, false);

    // Customer cannot login to admin portal (generic 401 prevents role enumeration) or hit admin endpoints (403)
    const adminPortalAttempt = await req("/api/admin/auth/login", {
      method: "POST",
      body: { email: USER_EMAIL, password: USER_PASS },
    });
    assert.equal(adminPortalAttempt.status, 401);

    const blockedOverview = await req("/api/admin/overview", { jar: customerJar });
    assert.equal(blockedOverview.status, 403);
  });

  it("supports customer profile, address CRUD, and password reset flow", async () => {
    const profRes = await req("/api/account/profile", {
      method: "PATCH",
      jar: customerJar,
      body: { name: "Camille Updated", phone: "+33611223344" },
    });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.user.name, "Camille Updated");

    const addrRes = await req("/api/account/addresses", {
      method: "POST",
      jar: customerJar,
      body: {
        label: "Paris Flat",
        fullName: "Camille Updated",
        line1: "24 Rue du Faubourg",
        city: "Paris",
        postalCode: "75008",
        country: "France",
        isDefault: true,
      },
    });
    assert.equal(addrRes.status, 201);
    const addrId = addrRes.data.address.id;

    const delAddr = await req(`/api/account/addresses/${addrId}`, {
      method: "DELETE",
      jar: customerJar,
    });
    assert.equal(delAddr.status, 200);

    // Customer Wishlist add / get / remove
    const wishAdd = await req("/api/account/wishlist", {
      method: "POST",
      jar: customerJar,
      body: { productId: "dior-jadore" },
    });
    assert.equal(wishAdd.status, 201);
    assert.equal(wishAdd.data.items.length, 1);

    const wishRemove = await req("/api/account/wishlist/dior-jadore", {
      method: "DELETE",
      jar: customerJar,
    });
    assert.equal(wishRemove.status, 200);
    assert.equal(wishRemove.data.items.length, 0);

    const forgotRes = await req("/api/auth/forgot-password", {
      method: "POST",
      body: { email: USER_EMAIL },
    });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.data.devResetToken);

    const resetRes = await req("/api/auth/reset-password", {
      method: "POST",
      body: { token: forgotRes.data.devResetToken, password: "NewVelvetPassword!9" },
    });
    assert.equal(resetRes.status, 200);

    // Old session should be invalidated after password reset
    const meAfterReset = await req("/api/auth/me", { jar: customerJar });
    assert.equal(meAfterReset.data.authenticated, false);

    // Re-login with new password
    const relogin = await req("/api/auth/login", {
      method: "POST",
      body: { email: USER_EMAIL, password: "NewVelvetPassword!9" },
    });
    assert.equal(relogin.status, 200);
    customerJar = relogin.jar;
  });

  it("requires ADMIN login and manages dynamic 3D uploads, drafts, procedural mode & publishing", async () => {
    const unauth = await req("/api/admin/overview");
    assert.equal(unauth.status, 401);

    const loginRes = await req("/api/admin/auth/login", {
      method: "POST",
      body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.admin.role, "ADMIN");
    adminJar = loginRes.jar;

    // Upload valid GLB binary header & test rejection of corrupt GLB
    const badFd = new FormData();
    badFd.append("kind", "model");
    badFd.append("file", new Blob([Buffer.from("not-a-glb")], { type: "model/gltf-binary" }), "bad.glb");
    const badUpload = await req("/api/admin/uploads", { method: "POST", body: badFd, jar: adminJar });
    assert.equal(badUpload.status, 400);

    const goodGlb = Buffer.alloc(24);
    goodGlb.write("glTF", 0, "ascii");
    goodGlb.writeUInt32LE(2, 4);
    goodGlb.writeUInt32LE(24, 8);
    const glbFd = new FormData();
    glbFd.append("kind", "model");
    glbFd.append("file", new Blob([goodGlb], { type: "model/gltf-binary" }), "oud-royale.glb");
    const goodUpload = await req("/api/admin/uploads", { method: "POST", body: glbFd, jar: adminJar });
    assert.equal(goodUpload.status, 201);
    assert.ok(goodUpload.data.url.startsWith("/uploads/models/"));

    // Verify uploaded GLB serves with proper MIME & CORS headers
    const assetRes = await fetch(`${baseUrl}${goodUpload.data.url}`, {
      headers: { Origin: "http://localhost:3000" },
    });
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get("content-type"), "model/gltf-binary");

    // Create Draft GLB Product (20% sale discount)
    const createDraft = await req("/api/admin/products", {
      method: "POST",
      jar: adminJar,
      body: {
        name: "Oud Royale QA",
        brand: "Maison Ambre",
        category: "Unisex",
        concentration: "Parfum",
        family: "Oud · Resin",
        originalPrice: 200,
        discountType: "percentage",
        discountValue: 20,
        saleEnabled: true,
        defaultSize: 100,
        sizes: [50, 100],
        stock: 15,
        modelType: "GLB",
        modelUrl: goodUpload.data.url,
        isActive: true,
        isPublished: false,
      },
    });
    assert.equal(createDraft.status, 201);
    assert.equal(createDraft.data.product.price, 160);
    assert.equal(createDraft.data.product.isPublished, false);
    createdProductId = createDraft.data.product.id;

    // Draft must NOT appear in public storefront catalog
    const pubBefore = await req("/api/products");
    assert.equal(pubBefore.data.products.some((p) => p.id === createdProductId), false);

    // Publish + switch to PROCEDURAL mode, verify modelVersion increments
    const pubPatch = await req(`/api/admin/products/${createdProductId}`, {
      method: "PATCH",
      jar: adminJar,
      body: {
        isPublished: true,
        modelType: "PROCEDURAL",
        modelConfiguration: {
          bottleShape: "amphora",
          bottleColor: "#f0e6d2",
          glassType: "smoked",
          liquidColor: "#d99b38",
          capStyle: "crown",
          capColor: "#cba052",
          labelText: "OUD ROYALE",
          brandName: "MAISON AMBRE",
        },
      },
    });
    assert.equal(pubPatch.status, 200);
    assert.equal(pubPatch.data.product.modelVersion, 2);

    const pubAfter = await req("/api/products");
    assert.equal(pubAfter.data.products.some((p) => p.id === createdProductId), true);
  });

  it("validates coupons server-side, places atomic customer orders, decrements & restores stock", async () => {
    // 100ml unit price = 160; x2 = 320 -> WELCOME20 gives 20% = 64
    const validateRes = await req("/api/coupons/validate", {
      method: "POST",
      body: {
        code: "WELCOME20",
        customerEmail: USER_EMAIL,
        items: [{ productId: createdProductId, size: 100, quantity: 2 }],
      },
    });
    assert.equal(validateRes.status, 200);
    assert.equal(validateRes.data.valid, true);
    assert.equal(validateRes.data.discountAmount, 64);

    // Place order as logged-in customer with full validated contact & shipping details
    const orderRes = await req("/api/orders", {
      method: "POST",
      jar: customerJar,
      body: {
        customerName: "Camille Updated",
        customerEmail: USER_EMAIL,
        customerPhone: "9876543210",
        shippingDetails: {
          houseFlat: "24B",
          streetArea: "MG Road, Indiranagar",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560038",
          country: "India",
        },
        deliveryInstructions: "Leave with concierge",
        couponCode: "WELCOME20",
        items: [{ productId: createdProductId, size: 100, quantity: 2 }],
      },
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.data.order.total, 256);

    // Verify customer sees their own order in /api/account/orders
    const myOrders = await req("/api/account/orders", { jar: customerJar });
    assert.equal(myOrders.status, 200);
    assert.equal(myOrders.data.orders.length, 1);

    // Verify stock decremented from 15 to 13
    const prodAfterOrder = await req(`/api/products/${createdProductId}`);
    assert.equal(prodAfterOrder.data.product.stock, 13);

    // Verify SQLite indexes exist cleanly
    const indexes = getDb()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL")
      .all()
      .map((r) => r.name);
    assert.ok(indexes.includes("idx_coupon_redemptions_coupon"));
    assert.ok(indexes.includes("idx_payment_records_order"));
    assert.ok(indexes.includes("idx_order_history_order"));

    // Verify coupon redemption, payment record, and initial status history were recorded atomically
    const redemptionsRes = await req("/api/admin/coupons/redemptions", { jar: adminJar });
    assert.equal(redemptionsRes.status, 200);
    assert.equal(redemptionsRes.data.redemptions.length, 1);
    assert.equal(redemptionsRes.data.redemptions[0].couponCode, "WELCOME20");
    assert.equal(redemptionsRes.data.redemptions[0].status, "applied");

    const orderDetailBefore = await req(`/api/admin/orders/${orderRes.data.order.id}`, {
      jar: adminJar,
    });
    assert.equal(orderDetailBefore.status, 200);
    assert.equal(orderDetailBefore.data.order.paymentRecords.length, 1);
    assert.equal(orderDetailBefore.data.order.statusHistory.length, 1);

    // Sales report & CSV export (blocked for customers, succeeds for admin)
    const userReportAttempt = await req("/api/admin/reports", { jar: customerJar });
    assert.equal(userReportAttempt.status, 403);

    const salesReportRes = await req("/api/admin/reports", { jar: adminJar });
    assert.equal(salesReportRes.status, 200);
    assert.equal(salesReportRes.data.netRevenue, 256);
    assert.equal(salesReportRes.data.discountTotal, 64);

    const csvRes = await fetch(`${baseUrl}/api/admin/reports/export?type=orders`, {
      headers: { Cookie: cookieHeader(adminJar) },
    });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get("content-type") || "").includes("text/csv"));
    const csvBody = await csvRes.text();
    assert.ok(csvBody.includes(orderRes.data.order.orderNumber));

    // Admin cancels order -> restores stock back to 15, records status history, payment refund & reverses coupon redemption
    const cancelRes = await req(`/api/admin/orders/${orderRes.data.order.id}`, {
      method: "PATCH",
      jar: adminJar,
      body: { status: "cancelled", paymentStatus: "refunded", note: "QA cancellation" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.order.statusHistory.length, 2);
    assert.equal(cancelRes.data.order.paymentRecords.length, 2);

    const redemptionsAfterCancel = await req("/api/admin/coupons/redemptions", { jar: adminJar });
    assert.equal(redemptionsAfterCancel.data.redemptions[0].status, "reversed");

    const prodAfterCancel = await req(`/api/products/${createdProductId}`);
    assert.equal(prodAfterCancel.data.product.stock, 15);
  });

  it("revokes admin session on logout", async () => {
    const out = await req("/api/admin/auth/logout", { method: "POST", jar: adminJar });
    assert.equal(out.status, 200);

    // Note: keep original cookie jar with old session token to verify server-side deletion
    const retryOverview = await req("/api/admin/overview", { jar: adminJar });
    assert.equal(retryOverview.status, 401);
  });
});
