import { Module } from '@nestjs/common';

import { RedirectService } from './redirect.service';
import { SeoController } from './seo.controller';
import { SeoService } from './seo.service';
import { SitemapService } from './sitemap.service';

/**
 * SeoModule
 *
 * Provides:
 *  - SeoService       — SeoMeta CRUD with auto-generated fallbacks
 *  - SitemapService   — XML sitemap generation (Redis-cached, 1 h TTL)
 *  - RedirectService  — 301 redirect management (Redis-cached)
 *
 * Dependencies resolved via global providers:
 *  - PrismaModule  (@Global)
 *  - RedisModule   (@Global — provides REDIS_CLIENT)
 *  - ConfigModule  (@Global)
 */
@Module({
  controllers: [SeoController],
  providers: [SeoService, SitemapService, RedirectService],
  exports: [RedirectService],
})
export class SeoModule {}
