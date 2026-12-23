import { NextResponse } from "next/server";

// In-memory sliding-window rate limiter (suitable for single-node / MVP deployments).
// For multi-instance horizontal scaling, replace bucket Map with Redis.
const buckets = new Map<string, { count: number; resetAt: number }>();

export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "local";
}

export function checkRateLimit(
  req: Request,
  routeKey: string,
  limit: number,
  windowMs: number,
): NextResponse | null {
  const now = Date.now();
  // Opportunistic cleanup to prevent unbounded memory growth
  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt < now) buckets.delete(k);
    }
  }
  const key = `${routeKey}:${getClientIp(req)}`;
  const existing = buckets.get(key);
  if (!existing || existing.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  existing.count += 1;
  if (existing.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return NextResponse.json(
      { error: `Too many requests. Please wait ${retryAfter}s and try again.` },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  return null;
}

export function resetRateLimitsForTests() {
  buckets.clear();
}

/**
 * CSRF / Same-Origin verification for state-changing requests.
 * Rejects requests whose Origin or Referer host does not match the request host (or APP_URL host).
 */
export function verifySameOrigin(req: Request): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const candidate = origin || referer;
  if (!candidate) {
    // Allow same-host non-browser API clients (curl/tests) that do not send Origin/Referer
    return null;
  }

  let sourceHost: string;
  try {
    sourceHost = new URL(candidate).host.toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const allowedHosts = new Set<string>();
  const hostHeader = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (hostHeader) allowedHosts.add(hostHeader.split(",")[0].trim().toLowerCase());

  if (process.env.APP_URL) {
    try {
      allowedHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }

  // Allow localhost <-> 127.0.0.1 pairing strictly on dev port if host matches
  if (hostHeader) {
    const h = hostHeader.split(",")[0].trim().toLowerCase();
    if (h.startsWith("localhost:")) allowedHosts.add(h.replace("localhost:", "127.0.0.1:"));
    if (h.startsWith("127.0.0.1:")) allowedHosts.add(h.replace("127.0.0.1:", "localhost:"));
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(sourceHost)) {
    return NextResponse.json(
      { error: "Cross-origin request blocked (CSRF protection)" },
      { status: 403 },
    );
  }
  return null;
}
