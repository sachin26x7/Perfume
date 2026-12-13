import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_ROOT = path.resolve(__dirname, "../..");

function loadEnvFile() {
  const envPath = path.join(BACKEND_ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

function resolveDevStableSecret(filename) {
  const envVal = process.env.JWT_SECRET?.trim();
  if (envVal) return envVal;
  if (process.env.NODE_ENV === "production") {
    throw new Error("CRITICAL: JWT_SECRET environment variable must be set in production.");
  }
  const secretPath = path.join(BACKEND_ROOT, "data", filename);
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, "utf8").trim();
  }
  const generated = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}

function normalizeOrigin(raw) {
  return String(raw || "")
    .trim()
    .replace(/\/+$/, "");
}

function parseOrigins(raw, extraOrigin = "") {
  const list = String(raw || "http://localhost:3000")
    .split(",")
    .map((o) => normalizeOrigin(o))
    .filter(Boolean);
  const extra = normalizeOrigin(extraOrigin);
  if (extra && !list.includes(extra)) {
    list.push(extra);
  }
  return Array.from(new Set(list));
}

const resolvedJwtSecret = resolveDevStableSecret(".dev-jwt-secret");

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || "0.0.0.0",
  frontendOrigins: parseOrigins(
    process.env.FRONTEND_ORIGIN || "http://localhost:3000",
    process.env.APP_URL || "",
  ),
  appUrl: normalizeOrigin(process.env.APP_URL || "http://localhost:3000"),
  publicBackendUrl: normalizeOrigin(
    process.env.PUBLIC_BACKEND_URL || `http://localhost:${process.env.PORT || 4000}`,
  ),
  dbPath: path.resolve(BACKEND_ROOT, process.env.DB_PATH || "./data/maison-ambre.db"),
  uploadDir: path.resolve(BACKEND_ROOT, process.env.UPLOAD_DIR || "./uploads"),
  storageProvider: process.env.STORAGE_PROVIDER || "local",
  s3PublicBaseUrl: process.env.S3_PUBLIC_BASE_URL || "",
  cookieSecure: process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",
  exposeDevResetToken:
    process.env.EXPOSE_DEV_RESET_TOKEN === "true" || process.env.NODE_ENV !== "production",
  adminCookieName: process.env.ADMIN_COOKIE_NAME || "maison_admin_session",
  adminRefreshCookieName: process.env.ADMIN_REFRESH_COOKIE_NAME || "maison_admin_refresh",
  customerCookieName: process.env.CUSTOMER_COOKIE_NAME || "maison_user_session",
  customerRefreshCookieName: process.env.CUSTOMER_REFRESH_COOKIE_NAME || "maison_user_refresh",
  csrfCookieName: process.env.CSRF_COOKIE_NAME || "maison_csrf_secret",
  jwtSecret: resolvedJwtSecret,
  csrfSecret: process.env.CSRF_SECRET?.trim() || resolvedJwtSecret,
  mfaEncryptionKey: process.env.MFA_ENCRYPTION_KEY?.trim() || resolvedJwtSecret,
  defaultAdminEmail: (process.env.ADMIN_EMAIL || "sachin26x7@gmail.com").trim().toLowerCase(),
  accessTokenTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 60 * 15),
  sessionTtlMs: 1000 * 60 * 60 * 24 * 7,
  rememberMeTtlMs: 1000 * 60 * 60 * 24 * 30,
  resetTokenTtlMs: 1000 * 60 * 30,
  trustProxy: process.env.TRUST_PROXY === "true",
};

const DEV_LAN_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|[a-z0-9-]+\.local|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

export function isTrustedOrigin(origin) {
  const cleanOrigin = normalizeOrigin(origin);
  if (!cleanOrigin) return false;
  if (env.frontendOrigins.includes(cleanOrigin)) return true;
  return env.nodeEnv !== "production" && DEV_LAN_ORIGIN_RE.test(cleanOrigin);
}
