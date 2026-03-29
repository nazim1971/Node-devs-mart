/**
 * Next.js 14 App Router robots.txt — served at /robots.txt
 *
 * Fetches the tenant-configured robots.txt from the NestJS API.
 * Falls back to a permissive default if the API is unavailable.
 */
import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';

import { TENANT_DATA_HEADER, decodeTenantHeader } from '../lib/tenant';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001/api/v1';

export const revalidate = 3600; // 1 hour

export default async function robots(): Promise<MetadataRoute.Robots> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  if (!tenantData) {
    return { rules: { userAgent: '*', allow: '/' } };
  }

  const rawDomain =
    tenantData.tenant.customDomain ??
    `${tenantData.tenant.subdomain}.${process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN ?? 'localhost:3000'}`;
  const protocol = rawDomain.startsWith('localhost') ? 'http' : 'https';
  const baseUrl = `${protocol}://${rawDomain}`;

  try {
    const res = await fetch(`${API_BASE}/seo/robots`, {
      headers: { 'x-tenant-id': tenantData.tenant.id },
      next: { revalidate: 3600 },
    });

    if (!res.ok) return defaultRobots(baseUrl);

    // The API returns plain text; parse it into Next.js's robots format.
    const text = await res.text();
    return parseRobotsTxt(text, baseUrl);
  } catch {
    return defaultRobots(baseUrl);
  }
}

function defaultRobots(baseUrl: string): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

/**
 * Basic robots.txt parser.
 * Reads the first User-agent block and extracts Allow/Disallow directives.
 * Sitemap line is extracted separately.
 */
function parseRobotsTxt(text: string, baseUrl: string): MetadataRoute.Robots {
  const lines = text.split('\n').map((l) => l.trim());
  const allows: string[] = [];
  const disallows: string[] = [];
  let sitemap: string | undefined;

  for (const line of lines) {
    if (line.toLowerCase().startsWith('allow:')) {
      allows.push(line.slice('allow:'.length).trim());
    } else if (line.toLowerCase().startsWith('disallow:')) {
      disallows.push(line.slice('disallow:'.length).trim());
    } else if (line.toLowerCase().startsWith('sitemap:')) {
      sitemap = line.slice('sitemap:'.length).trim();
    }
  }

  return {
    rules: {
      userAgent: '*',
      ...(allows.length ? { allow: allows } : {}),
      ...(disallows.length ? { disallow: disallows } : {}),
    },
    sitemap: sitemap ?? `${baseUrl}/sitemap.xml`,
  };
}
