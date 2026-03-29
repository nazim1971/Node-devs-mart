import type { UserRole } from '@mart/types';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';

import { CreateRedirectDto } from './dto/create-redirect.dto';
import { UpsertSeoMetaDto } from './dto/upsert-seo-meta.dto';
import { RedirectService } from './redirect.service';
import { SeoService } from './seo.service';
import { SitemapService } from './sitemap.service';

/**
 * SeoController
 *
 * Route order matters for NestJS — more specific routes must precede
 * parametric ones to prevent shadowing.
 *
 * Layout:
 *   GET    /seo/sitemap.xml            → raw XML sitemap
 *   POST   /seo/sitemap/regenerate     → purge sitemap cache + rebuild
 *   GET    /seo/robots                 → robots.txt content (for admin editor)
 *   PUT    /seo/robots                 → update robots.txt
 *   GET    /seo/redirects              → list all 301 redirects
 *   POST   /seo/redirects              → create / update a redirect
 *   GET    /seo/:entityType/:entityId  → get SEO meta (with fallback)
 *   PUT    /seo/:entityType/:entityId  → upsert SEO meta
 */
@Controller('seo')
export class SeoController {
  constructor(
    private readonly seoService: SeoService,
    private readonly sitemapService: SitemapService,
    private readonly redirectService: RedirectService,
  ) {}

  // ── Sitemap ───────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/seo/sitemap.xml
   * Returns the auto-generated XML sitemap for the tenant.
   * Cached in Redis for 1 hour; admin can force a regeneration below.
   */
  @Get('sitemap.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  async getSitemap(): Promise<string> {
    return this.sitemapService.getSitemap();
  }

  /**
   * POST /api/v1/seo/sitemap/regenerate
   * Purges the Redis sitemap cache and returns the freshly generated XML.
   * Restricted to OWNER and MANAGER roles.
   */
  @Post('sitemap/regenerate')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  @Header('Content-Type', 'application/xml; charset=utf-8')
  async regenerateSitemap(): Promise<string> {
    return this.sitemapService.regenerate();
  }

  // ── Robots.txt ────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/seo/robots
   * Returns the current robots.txt content for editing in the admin panel.
   */
  @Get('robots')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  async getRobots(): Promise<string> {
    return this.seoService.getRobotsTxt();
  }

  /**
   * PUT /api/v1/seo/robots
   * Updates the robots.txt content stored in store_settings.seo_settings.
   */
  @Put('robots')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateRobots(@Body('robotsTxt') robotsTxt: string): Promise<void> {
    await this.seoService.updateRobotsTxt(robotsTxt ?? '');
  }

  // ── Redirects ─────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/seo/redirects
   * List all 301 redirects for this tenant (admin view, authenticated).
   */
  @Get('redirects')
  findRedirects() {
    return this.redirectService.findAll();
  }

  /**
   * POST /api/v1/seo/redirects
   * Create a new 301 redirect. If fromPath already exists, it is updated.
   */
  @Post('redirects')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  createRedirect(@Body() dto: CreateRedirectDto) {
    return this.redirectService.create(dto);
  }

  // ── SEO Meta ──────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/seo/:entityType/:entityId
   * Retrieve SEO meta for a product or category.
   * If no explicit record exists, auto-generated fallback data is returned.
   */
  @Get(':entityType/:entityId')
  findMeta(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.seoService.findMeta(entityType, entityId);
  }

  /**
   * PUT /api/v1/seo/:entityType/:entityId
   * Create or update SEO meta for a product or category.
   * Only provided fields are updated (partial update semantics).
   */
  @Put(':entityType/:entityId')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  upsertMeta(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Body() dto: UpsertSeoMetaDto,
  ) {
    return this.seoService.upsertMeta(entityType, entityId, dto);
  }
}
