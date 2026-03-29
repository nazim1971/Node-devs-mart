import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';

import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { requireTenantStore } from '../tenant/tenant.context';

interface SitemapRow {
  slug: string;
  updated_at: Date;
}

const SITEMAP_TTL = 3_600; // 1 hour

@Injectable()
export class SitemapService {
  private readonly logger = new Logger(SitemapService.name);
  private readonly storefrontDomain: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {
    this.storefrontDomain = this.config.get<string>('STOREFRONT_DOMAIN') ?? 'localhost:3000';
  }

  // ── Public API ────────────────────────────────────────────────────────────────

  async getSitemap(): Promise<string> {
    const store = requireTenantStore();
    const cacheKey = this.cacheKey(store.tenant.id);

    const cached = await this.redis.get(cacheKey);
    if (cached) return cached;

    return this.buildAndCache(store.tenant.id, this.tenantBaseUrl(store.tenant));
  }

  async regenerate(): Promise<string> {
    const store = requireTenantStore();
    await this.redis.del(this.cacheKey(store.tenant.id));
    return this.buildAndCache(store.tenant.id, this.tenantBaseUrl(store.tenant));
  }

  // ── Private helpers ───────────────────────────────────────────────────────────

  private async buildAndCache(tenantId: string, baseUrl: string): Promise<string> {
    const db = this.prisma.forTenant();

    const [products, categories] = await Promise.all([
      db.$queryRaw<SitemapRow[]>`
        SELECT slug, updated_at FROM products WHERE is_active = TRUE ORDER BY updated_at DESC
      `,
      db.$queryRaw<SitemapRow[]>`
        SELECT slug, updated_at FROM categories WHERE is_active = TRUE ORDER BY updated_at DESC
      `,
    ]);

    const entries: string[] = [urlEntry(baseUrl, '/', 'daily', '1.0')];

    for (const cat of categories) {
      entries.push(urlEntry(baseUrl, `/category/${cat.slug}`, 'weekly', '0.8', cat.updated_at));
    }

    for (const prod of products) {
      entries.push(urlEntry(baseUrl, `/product/${prod.slug}`, 'weekly', '0.9', prod.updated_at));
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries,
      '</urlset>',
    ].join('\n');

    await this.redis
      .setex(this.cacheKey(tenantId), SITEMAP_TTL, xml)
      .catch((err: Error) => this.logger.warn(`Sitemap cache write failed: ${err.message}`));

    return xml;
  }

  private cacheKey(tenantId: string): string {
    return `seo:sitemap:${tenantId}`;
  }

  private tenantBaseUrl(tenant: { customDomain: string | null; subdomain: string }): string {
    if (tenant.customDomain) return `https://${tenant.customDomain}`;
    const protocol = this.storefrontDomain.startsWith('localhost') ? 'http' : 'https';
    return `${protocol}://${tenant.subdomain}.${this.storefrontDomain}`;
  }
}

// ── XML helpers ───────────────────────────────────────────────────────────────

function urlEntry(
  base: string,
  path: string,
  changefreq: string,
  priority: string,
  lastmod?: Date,
): string {
  const lines = [
    '  <url>',
    `    <loc>${xmlEscape(base)}${xmlEscape(path)}</loc>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
  ];

  if (lastmod) {
    lines.push(`    <lastmod>${lastmod.toISOString().split('T')[0]}</lastmod>`);
  }

  lines.push('  </url>');
  return lines.join('\n');
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
