import { getTenantClient, TenantSchemaManager } from '@mart/prisma';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';

import { PrismaService } from '../prisma/prisma.service';
import type { SeoRedirect } from '../seo/redirect.service';

// ── Response shape ────────────────────────────────────────────────────────────

export interface StorefrontTheme {
  primaryColor: string; // hex, e.g. '#3b82f6'
  fontFamily: string; // e.g. 'Inter'
  layoutMode: 'wide' | 'boxed';
}

export interface StorefrontTenantResponse {
  tenant: {
    id: string;
    name: string; // store display name
    subdomain: string;
    customDomain: string | null;
    status: string;
  };
  store: {
    name: string;
    description: string | null;
    logoUrl: string | null;
    faviconUrl: string | null;
    currency: string;
    language: string;
    contactEmail: string | null;
    contactPhone: string | null;
    socialLinks: Record<string, string>;
    theme: StorefrontTheme;
    analyticsSettings: {
      ga4Id: string | null;
      fbPixelId: string | null;
    };
  };
}

// ── Minimal store_settings row shape (what we read from the tenant schema) ────
interface StoreSettingsRow {
  name: string;
  description: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  currency: string;
  language: string;
  contact_email: string | null;
  contact_phone: string | null;
  social_links: Record<string, string> | null;
  theme_settings: Record<string, unknown> | null;
  analytics_settings: { ga4Id?: string; fbPixelId?: string } | null;
}

const CACHE_PREFIX = 'storefront:tenant:';
const CACHE_TTL_SECONDS = 300; // 5 minutes

@Injectable()
export class StorefrontService {
  private readonly logger = new Logger(StorefrontService.name);
  private readonly redis: IORedis;
  private readonly dbUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.dbUrl = this.config.getOrThrow<string>('DATABASE_URL');

    // Share the Redis connection configuration already used by BullMQ.
    this.redis = new IORedis({
      host: this.config.get<string>('REDIS_HOST', 'localhost'),
      port: this.config.get<number>('REDIS_PORT', 6379),
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });

    this.redis.on('error', (err: Error) => {
      this.logger.warn(`Storefront Redis error: ${err.message}`);
    });
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Resolve a tenant from a raw Host header value.
   * Checks Redis cache first; falls back to PostgreSQL when cache is cold.
   *
   * @param host  Full Host header, e.g. "acme.myplatform.com" or "acme-store.io"
   */
  async resolveByHost(host: string): Promise<StorefrontTenantResponse> {
    const normalizedHost = host.toLowerCase().split(':')[0]?.trim() ?? '';
    if (!normalizedHost) {
      throw new NotFoundException('Missing host');
    }

    // 1 — Redis cache
    const cacheKey = `${CACHE_PREFIX}${normalizedHost}`;
    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        this.logger.debug(`Cache HIT: ${normalizedHost}`);
        return JSON.parse(cached) as StorefrontTenantResponse;
      }
    } catch (err) {
      // Redis is optional — degrade gracefully if it's down
      this.logger.warn(`Redis GET failed: ${(err as Error).message}`);
    }
    this.logger.debug(`Cache MISS: ${normalizedHost}`);

    // 2 — Database lookup: match subdomain OR custom domain
    const identifier = this.parseSubdomainOrDomain(normalizedHost);

    const tenant = await this.prisma.tenant.findFirst({
      where: {
        OR: [{ subdomain: identifier }, { customDomain: normalizedHost }],
        status: 'ACTIVE',
      },
    });

    if (!tenant) {
      throw new NotFoundException(`No active tenant found for host: ${normalizedHost}`);
    }

    // 3 — Load store settings from tenant schema
    const schemaName = TenantSchemaManager.schemaNameFromId(tenant.id);
    const tenantDb = getTenantClient(schemaName, this.dbUrl);

    const rows = await tenantDb.$queryRaw<StoreSettingsRow[]>`
      SELECT
        name, description, logo_url, favicon_url,
        currency, language, contact_email, contact_phone,
        social_links, theme_settings, analytics_settings
      FROM store_settings
      LIMIT 1
    `;

    const settings = rows[0];

    const response: StorefrontTenantResponse = {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        subdomain: tenant.subdomain,
        customDomain: tenant.customDomain,
        status: tenant.status,
      },
      store: {
        name: settings?.name ?? tenant.name,
        description: settings?.description ?? null,
        logoUrl: settings?.logo_url ?? null,
        faviconUrl: settings?.favicon_url ?? null,
        currency: settings?.currency ?? 'USD',
        language: settings?.language ?? 'en',
        contactEmail: settings?.contact_email ?? null,
        contactPhone: settings?.contact_phone ?? null,
        socialLinks: (settings?.social_links as Record<string, string>) ?? {},
        theme: this.parseTheme(settings?.theme_settings),
        analyticsSettings: {
          ga4Id: settings?.analytics_settings?.ga4Id ?? null,
          fbPixelId: settings?.analytics_settings?.fbPixelId ?? null,
        },
      },
    };

    // 4 — Cache in Redis
    try {
      await this.redis.setex(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(response));
    } catch (err) {
      this.logger.warn(`Redis SETEX failed: ${(err as Error).message}`);
    }

    return response;
  }

  /**
   * Return all active redirects for a tenant (for Next.js middleware).
   * Reads from "seo:redirects:{tenantId}" Redis key set by RedirectService.
   * Falls back to a direct DB query when the cache is cold.
   */
  async getRedirectsForHost(host: string): Promise<SeoRedirect[]> {
    const tenantResponse = await this.resolveByHost(host);
    const tenantId = tenantResponse.tenant.id;
    const cacheKey = `seo:redirects:${tenantId}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) return JSON.parse(cached) as SeoRedirect[];
    } catch (err) {
      this.logger.warn(`Redirect cache read failed: ${(err as Error).message}`);
    }

    // Cache is cold — query DB directly using the tenant schema.
    const schemaName = TenantSchemaManager.schemaNameFromId(tenantId);
    const tenantDb = getTenantClient(schemaName, this.dbUrl);

    const redirects = await tenantDb.$queryRaw<SeoRedirect[]>`
      SELECT * FROM redirects WHERE is_active = TRUE
    `;

    // Warm the cache so subsequent middleware calls are fast.
    await this.redis
      .setex(cacheKey, 3_600, JSON.stringify(redirects))
      .catch((err: Error) => this.logger.warn(`Redirect cache write failed: ${err.message}`));

    return redirects;
  }

  /**
   * Invalidate the cached entry for a host — call this when store settings change.
   */
  async invalidateCache(subdomain: string): Promise<void> {
    try {
      await this.redis.del(`${CACHE_PREFIX}${subdomain}`);
    } catch {
      // best-effort
    }
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * From a host like "acme.myplatform.com" → "acme" (for subdomain lookup).
   * From a host like "acme-store.io" → keep as-is (custom domain, direct match).
   *
   * Returns null if the host looks like a platform-level host ('api', 'admin').
   */
  private parseSubdomainOrDomain(host: string): string {
    const PLATFORM_LABELS = new Set(['www', 'api', 'admin']);
    const labels = host.split('.');
    if (labels.length >= 3 && !PLATFORM_LABELS.has(labels[0] ?? '')) {
      // Has a meaningful subdomain
      return labels[0] ?? host;
    }
    // Custom domain — return the host itself
    return host;
  }

  private parseTheme(raw: Record<string, unknown> | null | undefined): StorefrontTheme {
    return {
      primaryColor: typeof raw?.primaryColor === 'string' ? raw.primaryColor : '#3b82f6',
      fontFamily: typeof raw?.fontFamily === 'string' ? raw.fontFamily : 'Inter',
      layoutMode: raw?.layoutMode === 'boxed' ? 'boxed' : 'wide',
    };
  }
}
