/**
 * Next.js 14 App Router sitemap — served at /sitemap.xml
 *
 * Fetches all active products and categories from the NestJS API
 * (which generates the XML from Redis cache) and returns the sitemap
 * in Next.js's structured format so it can optionally add its own
 * cache headers.
 *
 * The API endpoint itself caches the sitemap in Redis for 1 hour.
 * Next.js ISR revalidation is set to the same TTL.
 */
import { headers } from 'next/headers';

import { TENANT_DATA_HEADER, decodeTenantHeader } from '../lib/tenant';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001/api/v1';

export const revalidate = 3600; // 1 hour — matches Redis TTL

interface SitemapUrl {
  url: string;
  lastModified?: string;
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
}

export default async function sitemap(): Promise<SitemapUrl[]> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  if (!tenantData) return [];

  const tenantId = tenantData.tenant.id;

  // Build the canonical base URL for this tenant
  const rawDomain =
    tenantData.tenant.customDomain ??
    `${tenantData.tenant.subdomain}.${process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN ?? 'localhost:3000'}`;
  const protocol = rawDomain.startsWith('localhost') ? 'http' : 'https';
  const baseUrl = `${protocol}://${rawDomain}`;

  try {
    const res = await fetch(`${API_BASE}/seo/sitemap.xml`, {
      headers: { 'x-tenant-id': tenantId },
      next: { revalidate: 3600 },
    });

    if (!res.ok) return fallbackSitemap(baseUrl);

    // Parse the XML returned by the API and convert to Next.js format.
    const xml = await res.text();
    return parseSitemapXml(xml);
  } catch {
    return fallbackSitemap(baseUrl);
  }
}

/** Minimal fallback when the API is unreachable. */
function fallbackSitemap(baseUrl: string): SitemapUrl[] {
  return [{ url: baseUrl, changeFrequency: 'daily', priority: 1.0 }];
}

/** Extract <loc> and <lastmod> entries from the API-generated XML. */
function parseSitemapXml(xml: string): SitemapUrl[] {
  const urls: SitemapUrl[] = [];
  const urlRegex = /<url>([\s\S]*?)<\/url>/g;
  let match: RegExpExecArray | null;

  while ((match = urlRegex.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const loc = /<loc>(.*?)<\/loc>/.exec(block)?.[1];
    const lastmod = /<lastmod>(.*?)<\/lastmod>/.exec(block)?.[1];
    const priority = /<priority>(.*?)<\/priority>/.exec(block)?.[1];

    if (loc) {
      urls.push({
        url: loc,
        ...(lastmod ? { lastModified: lastmod } : {}),
        ...(priority ? { priority: parseFloat(priority) } : {}),
        changeFrequency: 'weekly',
      });
    }
  }

  return urls;
}
