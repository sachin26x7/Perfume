import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LOOPBACK_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const LOOPBACK_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

function resolveBackendTarget(): string | null {
  const raw = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000"
  )
    .trim()
    .replace(/\/+$/, "");

  if (!/^https?:\/\/.+/i.test(raw)) return null;
  return raw;
}

function getRequestHost(req: NextRequest): string {
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return fwdHost || req.headers.get("host") || req.nextUrl.host || "";
}

function isRequestHttps(req: NextRequest): boolean {
  const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (fwdProto) return fwdProto === "https";
  return req.nextUrl.protocol === "https:";
}

function adaptSetCookieHeader(rawCookie: string, httpsFrontend: boolean): string {
  // Always bind proxied cookies first-party to the active frontend host
  let updated = rawCookie.replace(/;\s*domain=[^;]*/gi, "");
  if (httpsFrontend) {
    if (!/;\s*secure\b/i.test(updated)) {
      updated = `${updated}; Secure`;
    }
  } else {
    updated = updated.replace(/;\s*secure\b/gi, "");
  }
  return updated;
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path: segments = [] } = await context.params;
  if (segments.some((seg) => seg === ".." || seg.includes("\\"))) {
    return NextResponse.json({ error: "Invalid API path." }, { status: 400 });
  }

  const targetBase = resolveBackendTarget();
  const reqHost = getRequestHost(req);
  if (!targetBase) {
    return NextResponse.json(
      { error: "Configured BACKEND_URL is invalid." },
      { status: 503 },
    );
  }
  if (LOOPBACK_URL_RE.test(targetBase) && reqHost && !LOOPBACK_HOST_RE.test(reqHost)) {
    return NextResponse.json(
      {
        error:
          "Backend server URL is not configured for production (set BACKEND_URL in Netlify environment variables).",
      },
      { status: 503 },
    );
  }

  // Enforce strict same-origin check on state-changing browser requests hitting the proxy
  const method = req.method.toUpperCase();
  const originHeader = req.headers.get("origin");
  if (originHeader && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (reqHost && originHost !== reqHost.toLowerCase()) {
        return NextResponse.json(
          { error: "Cross-origin request rejected by frontend proxy." },
          { status: 403 },
        );
      }
    } catch {
      return NextResponse.json({ error: "Malformed Origin header." }, { status: 403 });
    }
  }

  const upstreamUrl = `${targetBase}/api/${segments.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const passthroughHeaders = [
    "accept",
    "authorization",
    "content-type",
    "cookie",
    "origin",
    "user-agent",
    "x-csrf-token",
    "x-requested-with",
  ];
  for (const h of passthroughHeaders) {
    const val = req.headers.get(h);
    if (val) forwardHeaders.set(h, val);
  }

  const clientIp =
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (clientIp) {
    forwardHeaders.set("x-forwarded-for", clientIp);
  }
  forwardHeaders.set("x-forwarded-proto", isRequestHttps(req) ? "https" : "http");
  if (reqHost) forwardHeaders.set("x-forwarded-host", reqHost);

  const hasBody = method !== "GET" && method !== "HEAD";
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method,
      headers: forwardHeaders,
      body: hasBody && bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return NextResponse.json(
      {
        error: isAbort
          ? "The authentication server is taking too long to respond (cold start). Please try again."
          : "Unable to reach the Maison Ambre backend server right now.",
      },
      { status: isAbort ? 504 : 503 },
    );
  } finally {
    clearTimeout(timer);
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      lower === "set-cookie" ||
      lower === "content-encoding" ||
      lower === "content-length" ||
      lower === "transfer-encoding" ||
      lower === "connection" ||
      lower === "keep-alive"
    ) {
      return;
    }
    responseHeaders.set(key, value);
  });

  const httpsFrontend = isRequestHttps(req);
  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  for (const cookieStr of setCookies) {
    responseHeaders.append("Set-Cookie", adaptSetCookieHeader(cookieStr, httpsFrontend));
  }
  if (setCookies.length === 0) {
    const fallbackCookie = upstream.headers.get("set-cookie");
    if (fallbackCookie) {
      responseHeaders.append("Set-Cookie", adaptSetCookieHeader(fallbackCookie, httpsFrontend));
    }
  }

  const payload = method === "HEAD" ? null : await upstream.arrayBuffer();
  return new NextResponse(payload, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
export const HEAD = handleProxy;
export const OPTIONS = handleProxy;
