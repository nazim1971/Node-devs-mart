import { Controller, Get, NotFoundException, Query } from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import type { SeoRedirect } from '../seo/redirect.service';

import { StorefrontService, type StorefrontTenantResponse } from './storefront.service';

/**
 * StorefrontController — exposes public endpoints consumed by the Next.js
 * storefront middleware and server components.
 *
 * All routes are decorated with @Public() to bypass the global JwtAuthGuard.
 * This controller is also excluded from TenantMiddleware in app.module.ts.
 */
@Controller('storefront')
export class StorefrontController {
  constructor(private readonly storefront: StorefrontService) {}

  /**
   * GET /api/v1/storefront/tenant?host=acme.myplatform.com
   *
   * Called by the Next.js middleware on every uncached request.
   * Returns tenant metadata + store settings needed for:
   *   - Theme CSS variables (primary color, font)
   *   - Header/Footer rendering (logo, nav)
   *   - Metadata generation (store name, favicon)
   */
  @Public()
  @Get('tenant')
  async resolveTenant(@Query('host') host: string): Promise<StorefrontTenantResponse> {
    if (!host) {
      throw new NotFoundException('host query param is required');
    }
    return this.storefront.resolveByHost(host);
  }

  /**
   * GET /api/v1/storefront/redirects?host=acme.myplatform.com
   *
   * Returns all active 301 redirects for a tenant.
   * Consumed by the Next.js middleware before serving each page.
   * Data is served from a Redis cache (TTL 1 h); the cache is populated
   * by RedirectService whenever a redirect is created or updated.
   */
  @Public()
  @Get('redirects')
  async getRedirects(@Query('host') host: string): Promise<SeoRedirect[]> {
    if (!host) {
      throw new NotFoundException('host query param is required');
    }
    return this.storefront.getRedirectsForHost(host);
  }
}
