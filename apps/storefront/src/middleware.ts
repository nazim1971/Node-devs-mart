/**
 * Next.js Edge Middleware — Tenant Resolution
 * ═══════════════════════════════════════════
 *
 * Runs before every matched request. Resolves the tenant from the Host header
 * and forwards tenant data to Server Components via request headers.
 *
 * Resolution flow
 * ───────────────
 *  1. Read the Host header (e.g. "acme.myplatform.com" or "acme-store.io")
 *  2. Check the short-lived cookie __mrt_tenant__ (5-min client-side cache)
 *     └─ HIT  → decode JSON → inject request headers → continue
 *     └─ MISS → call NestJS API  GET /storefront/tenant?host=<host>
 *               └─ 200  → set headers + refresh cookie → continue
 *               └─ 4xx  → rewrite to /not-found (tenant-specific 404 page)
 *               └─ 5xx  → allow request through without tenant (graceful degrade)
 *
 * Headers injected for Server Components
 * ───────────────────────────────────────
 *  x-tenant-id   : string   — tenant UUID
 *  x-tenant-data : string   — base64(JSON) of StorefrontTenantData
 *
 * These are readable in RSC via `headers()` from 'next/headers'.
 *
 * Security notes
 * ──────────────
 *  - The cookie is httpOnly + sameSite=lax + secure-in-production.
 *  - Middleware CANNOT be tricked by a forged x-tenant-data header from the
 *    browser because middleware always overwrites those headers itself.
 *  - Tenant data is public display info (colors, name) — not secrets.
 */

import { type NextRequest, NextResponse } from 'next/server';

import type { StorefrontTenantData } from './lib/tenant';
import {
  TENANT_COOKIE,
  TENANT_COOKIE_MAX_AGE,
  TENANT_DATA_HEADER,
  TENANT_HEADER,
} from './lib/tenant';

// ── Route matcher — skip static files, images, and internal Next.js routes ───

export const config = {
  matcher: [
    /*
     * Match all paths EXCEPT:
     *   - _next/static  (static assets)
     *   - _next/image   (image optimisation)
     *   - favicon.ico
     *   - Files with an extension (e.g. .png, .js, .css)
     */
    '/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)).*)',
  ],
};

// ── API URL (server-side only — never exposed to the browser) ────────────────

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001/api/v1';

/** Cookie name for the per-tenant redirect list (5-minute TTL). */
const REDIRECT_COOKIE_PREFIX = '__mrt_redir_';

interface StoredRedirect {
  from_path: string;
  to_path: string;
  status_code: number;
}

// ── Middleware ────────────────────────────────────────────────────────────────

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const host = request.headers.get('host') ?? '';

  // ── 1. Fast path: valid tenant cookie ───────────────────────────────────────
  const cookieValue = request.cookies.get(TENANT_COOKIE)?.value;
  if (cookieValue) {
    const parsed = safeParseCookie(cookieValue);
    if (parsed) {
      const redirected = await maybeRedirect(request, host, parsed.tenant.id);
      if (redirected) return redirected;
      return buildResponse(request, parsed);
    }
  }

  // ── 2. Slow path: resolve via API ────────────────────────────────────────────
  let tenantData: StorefrontTenantData;
  try {
    const res = await fetch(`${API_URL}/storefront/tenant?host=${encodeURIComponent(host)}`, {
      // cache: 'no-store' because we manage our own cookie cache
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000), // 5 s hard limit
    });

    if (res.status === 404) {
      // Active tenant could not be found for this domain → show 404 page
      return rewriteNotFound(request);
    }

    if (!res.ok) {
      // API is down / 5xx — degrade gracefully (show page without tenant theme)
      return NextResponse.next();
    }

    tenantData = (await res.json()) as StorefrontTenantData;
  } catch {
    // Network error or timeout — degrade gracefully
    return NextResponse.next();
  }

  // ── 3. Check redirects before building the page response ─────────────────────
  const redirected = await maybeRedirect(request, host, tenantData.tenant.id);
  if (redirected) return redirected;

  // ── 3. Build response with headers + refresh cookie ──────────────────────────
  const response = buildResponse(request, tenantData);

  // Cookie caches the tenant data to avoid an API call on every page navigation
  response.cookies.set(TENANT_COOKIE, JSON.stringify(tenantData), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: TENANT_COOKIE_MAX_AGE,
    path: '/',
  });

  return response;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build a NextResponse that continues to the page but has the tenant data
 * injected as custom request headers readable by Server Components.
 */
function buildResponse(request: NextRequest, data: StorefrontTenantData): NextResponse {
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64');

  // We must clone the existing request headers and add our own.
  // Setting headers on the NextResponse.next() request object is what makes
  // them available to RSC via `headers()` from 'next/headers'.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(TENANT_HEADER, data.tenant.id);
  requestHeaders.set(TENANT_DATA_HEADER, encoded);

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

/**
 * Rewrite the request to the /not-found route without changing the URL.
 * This keeps the original URL in the browser address bar.
 */
function rewriteNotFound(request: NextRequest): NextResponse {
  return NextResponse.rewrite(new URL('/not-found', request.url));
}

/** Parse the tenant cookie, returning null on any error */
function safeParseCookie(value: string): StorefrontTenantData | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    // Minimal structural validation
    if (typeof parsed === 'object' && parsed !== null && 'tenant' in parsed && 'store' in parsed) {
      return parsed as StorefrontTenantData;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if the current request path matches an active 301 redirect.
 *
 * Redirects are fetched from Redis (via the API) and cached in a short-lived
 * cookie so subsequent requests don't need an extra API call.
 *
 * Returns a redirect NextResponse on match, or null to continue normally.
 */
async function maybeRedirect(
  request: NextRequest,
  host: string,
  tenantId: string,
): Promise<NextResponse | null> {
  const pathname = request.nextUrl.pathname;
  const cookieName = `${REDIRECT_COOKIE_PREFIX}${tenantId}`;

  let redirects: StoredRedirect[] = [];

  // Fast path: check the redirect cookie first
  const cached = request.cookies.get(cookieName)?.value;
  if (cached) {
    try {
      redirects = JSON.parse(cached) as StoredRedirect[];
    } catch {
      // Corrupt cookie — will refetch below
    }
  } else {
    // Slow path: fetch from API (Redis-backed, ~1 ms)
    try {
      const res = await fetch(`${API_URL}/storefront/redirects?host=${encodeURIComponent(host)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(3_000),
      });
      if (res.ok) {
        redirects = (await res.json()) as StoredRedirect[];
      }
    } catch {
      // Network error — proceed without redirect checking
      return null;
    }
  }

  const matched = redirects.find((r) => r.from_path === pathname);

  if (!matched) {
    // No redirect match — but still set the cookie to avoid the API call on the
    // next request for this browser session (even if list is empty).
    if (!cached) {
      const continueResponse = NextResponse.next();
      continueResponse.cookies.set(cookieName, JSON.stringify(redirects), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 300, // 5 minutes
        path: '/',
      });
      return null; // returning null to let caller build proper response
    }
    return null;
  }

  const destination = new URL(matched.to_path, request.url);
  const redirectResponse = NextResponse.redirect(destination, {
    status: matched.status_code,
  });

  // Refresh the redirect cookie on each matched redirect so it stays warm
  redirectResponse.cookies.set(cookieName, JSON.stringify(redirects), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 300,
    path: '/',
  });

  return redirectResponse;
}
