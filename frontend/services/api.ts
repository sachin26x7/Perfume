const CONFIGURED_PUBLIC_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"
)
  .trim()
  .replace(/\/+$/, "");

export const PUBLIC_API_URL = CONFIGURED_PUBLIC_API_URL;

export const SERVER_BACKEND_URL = (
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4000"
)
  .trim()
  .replace(/\/+$/, "");

const LOOPBACK_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?/i;

function getConfiguredHost(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function getPublicApiUrl(): string {
  if (typeof window === "undefined") return CONFIGURED_PUBLIC_API_URL;
  const browserHost = window.location.hostname.toLowerCase();
  const isBrowserLoopback =
    browserHost === "localhost" || browserHost === "127.0.0.1" || browserHost === "::1";

  if (isBrowserLoopback && LOOPBACK_URL_RE.test(CONFIGURED_PUBLIC_API_URL)) {
    return CONFIGURED_PUBLIC_API_URL;
  }

  const configuredHost = getConfiguredHost(CONFIGURED_PUBLIC_API_URL);
  if (configuredHost && configuredHost === browserHost) {
    return CONFIGURED_PUBLIC_API_URL;
  }

  // Same-origin Next.js proxy (/app/api/[...path]/route.ts) binds HttpOnly SameSite=Lax cookies
  // first-party across Netlify -> Render deployments and mobile LAN access.
  return "";
}

export function getApiBaseUrl(): string {
  return typeof window === "undefined" ? SERVER_BACKEND_URL : getPublicApiUrl();
}

export function resolveAssetUrl(
  rawUrl?: string | null,
  version?: number | null,
): string {
  if (!rawUrl) return "";
  let resolved = rawUrl;
  if (version && version > 1 && /\.(glb|gltf)(\?.*)?$/i.test(resolved)) {
    const join = resolved.includes("?") ? "&" : "?";
    resolved = `${resolved}${join}v=${version}`;
  }
  return resolved;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 45000,
): Promise<Response> {
  if (init.signal || typeof AbortController === "undefined") {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let inMemoryCsrfToken: string | null = null;

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (typeof window === "undefined") return "";
  if (inMemoryCsrfToken && !forceRefresh) return inMemoryCsrfToken;
  try {
    const res = await fetchWithTimeout(`${getPublicApiUrl()}/api/auth/csrf`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const data = (await res.json()) as { csrfToken?: string };
    if (res.ok && data.csrfToken) {
      inMemoryCsrfToken = data.csrfToken;
      return data.csrfToken;
    }
  } catch {
    // ignore
  }
  return "";
}

async function tryClientRefresh(apiPath: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const refreshEndpoint = apiPath.startsWith("/api/admin")
    ? "/api/admin/auth/refresh"
    : "/api/auth/refresh";
  const csrf = await ensureCsrfToken();
  const headers: Record<string, string> = {};
  if (csrf) headers["X-CSRF-Token"] = csrf;
  try {
    const r = await fetchWithTimeout(`${getPublicApiUrl()}${refreshEndpoint}`, {
      method: "POST",
      headers,
      credentials: "include",
      cache: "no-store",
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
  cookieHeader?: string,
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const base = getApiBaseUrl();
  const method = (init.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";

  const sendOnce = async (forceCsrf = false) => {
    const headers = new Headers(init.headers || {});
    if (cookieHeader) {
      headers.set("cookie", cookieHeader);
    }
    if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (typeof window !== "undefined" && isMutation && !headers.has("X-CSRF-Token")) {
      const csrf = await ensureCsrfToken(forceCsrf);
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }

    return fetchWithTimeout(`${base}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      credentials: "include",
    });
  };

  const sendSafe = async (forceCsrf = false): Promise<Response | null> => {
    try {
      return await sendOnce(forceCsrf);
    } catch {
      return null;
    }
  };

  let res: Response;
  try {
    res = await sendOnce(false);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: isAbort ? 408 : 503,
      data: {
        error: isAbort
          ? "Request timed out. Please check your connection."
          : "Unable to reach the Maison Ambre server.",
      } as T & { error?: string },
    };
  }

  // Retry once if CSRF token needed refresh in browser
  if (typeof window !== "undefined" && res.status === 403 && isMutation) {
    const clone = await res.clone().json().catch(() => ({})) as { error?: string };
    if (String(clone.error || "").toLowerCase().includes("csrf")) {
      inMemoryCsrfToken = null;
      const retryRes = await sendSafe(true);
      if (retryRes) res = retryRes;
    }
  }

  // Transparently rotate short-lived 15m access JWT in browser if refresh cookie is valid
  if (
    typeof window !== "undefined" &&
    res.status === 401 &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/refresh") &&
    !path.includes("/auth/verify-2fa")
  ) {
    const refreshed = await tryClientRefresh(path);
    if (refreshed) {
      const retryRes = await sendSafe(false);
      if (retryRes) res = retryRes;
    }
  }

  const data = await res.json().catch(() => ({} as T & { error?: string }));
  return { ok: res.ok, status: res.status, data };
}

export async function downloadProtectedCsv(
  type: "orders" | "sales" | "inventory" | "redemptions",
  filename: string,
  params: Record<string, string> = {},
): Promise<void> {
  const qs = new URLSearchParams({ type, ...params });
  const endpoint = `/api/admin/reports/export?${qs.toString()}`;
  const apiBase = getPublicApiUrl();
  let res = await fetchWithTimeout(`${apiBase}${endpoint}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (res.status === 401) {
    const refreshed = await tryClientRefresh(endpoint);
    if (refreshed) {
      res = await fetchWithTimeout(`${apiBase}${endpoint}`, {
        credentials: "include",
        cache: "no-store",
      });
    }
  }
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
