import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_HOST = /^https:\/\/(us|eu)\.i\.posthog\.com$/;
const FORWARDED_REQUEST_HEADERS = ["accept", "content-type", "content-encoding", "user-agent"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control", "content-encoding", "etag", "last-modified", "expires"];

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function proxyPostHog(request: NextRequest, context: RouteContext) {
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (!host || !ALLOWED_HOST.test(host)) {
    return new Response("Analytics proxy is not configured.", { status: 503 });
  }

  const { path } = await context.params;
  if (!path.length || path.some((part) => part === "." || part === "..")) {
    return new Response("Not found.", { status: 404 });
  }

  const assetRequest = path[0] === "static" || path[0] === "array";
  const upstreamHost = assetRequest
    ? host.replace(".i.posthog.com", "-assets.i.posthog.com")
    : host;
  const upstreamPath = "/" + path.map((part) => encodeURIComponent(part)).join("/");
  const upstreamUrl = new URL(upstreamPath + request.nextUrl.search, upstreamHost);
  const headers = new Headers();

  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS";
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8_000)
    });
    const responseHeaders = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response("Analytics service is temporarily unavailable.", { status: 502 });
  }
}

export const GET = proxyPostHog;
export const POST = proxyPostHog;
export const HEAD = proxyPostHog;
export const OPTIONS = proxyPostHog;
