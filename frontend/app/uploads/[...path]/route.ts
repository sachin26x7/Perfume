import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

async function handleAssetProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path: segments = [] } = await context.params;
  if (segments.length === 0 || segments.some((seg) => seg === ".." || seg.includes("\\"))) {
    return NextResponse.json({ error: "Invalid asset path." }, { status: 400 });
  }

  const targetBase = resolveBackendTarget();
  if (!targetBase) {
    return NextResponse.json({ error: "Backend URL not configured." }, { status: 503 });
  }

  const upstreamUrl = `${targetBase}/uploads/${segments.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      signal: controller.signal,
    });
    const headers = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);
    const cacheControl = upstream.headers.get("cache-control");
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    headers.set("X-Content-Type-Options", "nosniff");

    const data = req.method === "HEAD" ? null : await upstream.arrayBuffer();
    return new NextResponse(data, { status: upstream.status, headers });
  } catch {
    return NextResponse.json({ error: "Unable to load uploaded asset." }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}

export const GET = handleAssetProxy;
export const HEAD = handleAssetProxy;
