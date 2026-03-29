/**
 * ISR revalidation webhook — POST /api/revalidate
 *
 * Called by the NestJS API after any product, category, or SEO record is
 * created/updated/deleted. Purges the Next.js ISR cache for the affected tag.
 *
 * Request:
 *   Header: x-revalidate-secret: <REVALIDATE_SECRET env var>
 *   Body:   { "tag": "tenant-<id>-product-<slug>" }
 *
 * Supported tag patterns (documented here for the NestJS integration):
 *   tenant-{tenantId}-products          → all products for the tenant
 *   tenant-{tenantId}-product-{slug}    → specific product detail
 *   tenant-{tenantId}-categories        → category tree
 *   tenant-{tenantId}-category-{slug}   → specific category page
 *   tenant-{tenantId}-seo-{type}-{id}   → SEO meta record
 *
 * Security:
 *   - Shared secret validated on every request.
 *   - Tag value is validated as a non-empty string; no further interpretation
 *     is needed because revalidateTag() treats it as an opaque string.
 */

import { type NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';

export async function POST(request: NextRequest): Promise<NextResponse> {
  // ── Auth ────────────────────────────────────────────────────────────────────
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    // Misconfiguration — do not allow revalidation without a secret
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 });
  }

  const incomingSecret = request.headers.get('x-revalidate-secret');
  if (incomingSecret !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // ── Parse body ──────────────────────────────────────────────────────────────
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('tag' in body) ||
    typeof (body as Record<string, unknown>).tag !== 'string' ||
    !(body as { tag: string }).tag.trim()
  ) {
    return NextResponse.json(
      { error: 'Body must be { "tag": "<non-empty string>" }' },
      { status: 400 },
    );
  }

  const tag = (body as { tag: string }).tag.trim();

  // ── Revalidate ───────────────────────────────────────────────────────────────
  try {
    revalidateTag(tag);
    return NextResponse.json({ revalidated: true, tag }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: `Revalidation failed: ${message}` }, { status: 500 });
  }
}
