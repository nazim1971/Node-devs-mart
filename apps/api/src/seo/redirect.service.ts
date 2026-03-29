import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';

import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { requireTenantStore } from '../tenant/tenant.context';

import type { CreateRedirectDto } from './dto/create-redirect.dto';

export interface SeoRedirect {
  id: string;
  from_path: string;
  to_path: string;
  status_code: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

const REDIRECT_TTL = 3_600; // 1 hour

@Injectable()
export class RedirectService {
  private readonly logger = new Logger(RedirectService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  // ── Public API ────────────────────────────────────────────────────────────────

  async create(dto: CreateRedirectDto): Promise<SeoRedirect> {
    const store = requireTenantStore();
    const db = this.prisma.forTenant();

    if (dto.fromPath === dto.toPath) {
      throw new ConflictException('fromPath and toPath must be different.');
    }

    const [redirect] = await db.$queryRaw<SeoRedirect[]>`
      INSERT INTO redirects (from_path, to_path, status_code)
      VALUES (${dto.fromPath}, ${dto.toPath}, 301)
      ON CONFLICT (from_path) DO UPDATE
        SET to_path     = EXCLUDED.to_path,
            updated_at  = NOW()
      RETURNING *
    `;

    // Invalidate cache so storefront picks up the new redirect immediately.
    await this.invalidateCache(store.tenant.id);

    return redirect;
  }

  async findAll(): Promise<SeoRedirect[]> {
    const db = this.prisma.forTenant();
    return db.$queryRaw<SeoRedirect[]>`
      SELECT * FROM redirects ORDER BY created_at DESC
    `;
  }

  /**
   * Return all active redirects for a tenant, reading from Redis cache.
   * Falls back to DB and writes the cache when the key is cold.
   *
   * Consumed by the storefront middleware via GET /storefront/redirects.
   */
  async findAllCached(tenantId: string, _schemaName: string): Promise<SeoRedirect[]> {
    const key = this.cacheKey(tenantId);

    try {
      const cached = await this.redis.get(key);
      if (cached) return JSON.parse(cached) as SeoRedirect[];
    } catch (err) {
      this.logger.warn(`Redirect cache read failed: ${(err as Error).message}`);
    }

    const db = this.prisma.forTenant();
    const redirects = await db.$queryRaw<SeoRedirect[]>`
      SELECT * FROM redirects WHERE is_active = TRUE
    `;

    await this.writeCache(key, redirects);
    return redirects;
  }

  // ── Private helpers ───────────────────────────────────────────────────────────

  private async invalidateCache(tenantId: string): Promise<void> {
    await this.redis
      .del(this.cacheKey(tenantId))
      .catch((err: Error) => this.logger.warn(`Cache invalidation failed: ${err.message}`));
  }

  private async writeCache(key: string, redirects: SeoRedirect[]): Promise<void> {
    await this.redis
      .setex(key, REDIRECT_TTL, JSON.stringify(redirects))
      .catch((err: Error) => this.logger.warn(`Redirect cache write failed: ${err.message}`));
  }

  private cacheKey(tenantId: string): string {
    return `seo:redirects:${tenantId}`;
  }
}
