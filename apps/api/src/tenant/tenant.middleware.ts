import type { IncomingMessage, ServerResponse } from 'node:http';

import { TenantSchemaManager } from '@mart/prisma';
import { Injectable, NestMiddleware, Logger, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { tenantStorage } from './tenant.context';

/**
 * TenantMiddleware — runs on every inbound request.
 *
 * Resolution order
 * ────────────────
 * 1. `x-tenant-id` header  (preferred for API/mobile clients)
 * 2. Subdomain from `Host` header  (e.g. "acme.myplatform.com" → "acme")
 *
 * If neither is present the middleware continues without setting a context.
 * Routes that require a tenant must protect themselves with a TenantGuard
 * (added in a later step) which calls requireTenantStore().
 *
 * Context propagation
 * ───────────────────
 * The resolved tenant is stored in AsyncLocalStorage and is available to every
 * `await`-chain that starts inside this request — no argument passing needed.
 *
 *   Request → TenantMiddleware (resolves + stores) → Controller → Service
 *                                                                      ↓
 *                                                         PrismaService.forTenant()
 *                                                         reads tenantStorage
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TenantMiddleware.name);

  constructor(private readonly prisma: PrismaService) {}

  async use(
    req: IncomingMessage & { headers: Record<string, string | string[] | undefined> },
    _res: ServerResponse,
    next: () => void,
  ): Promise<void> {
    const identifier = this.extractIdentifier(req.headers);

    if (!identifier) {
      // No tenant signal — continue without context (health checks, etc.)
      next();
      return;
    }

    const tenant = await this.prisma.tenant.findFirst({
      where: {
        OR: [{ subdomain: identifier }, { customDomain: identifier }],
        status: 'ACTIVE',
      },
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant "${identifier}" not found or inactive`);
    }

    const schemaName = TenantSchemaManager.schemaNameFromId(tenant.id);

    // Run the remaining pipeline inside the tenant context.
    // AsyncLocalStorage propagates the store to all async descendants.
    tenantStorage.run({ tenant, schemaName }, () => {
      this.logger.debug(`Tenant resolved: ${tenant.subdomain} → schema ${schemaName}`);
      next();
    });
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Extracts a plain string tenant identifier from the request.
   * Returns undefined if no usable identifier is found.
   */
  private extractIdentifier(
    headers: Record<string, string | string[] | undefined>,
  ): string | undefined {
    // 1. Explicit header (API clients, mobile apps, Postman testing)
    const headerValue = headers['x-tenant-id'];
    if (headerValue) {
      return Array.isArray(headerValue) ? headerValue[0] : headerValue;
    }

    // 2. Subdomain  e.g. "acme.myplatform.com:3001" → "acme"
    const host = (Array.isArray(headers['host']) ? headers['host'][0] : headers['host']) ?? '';
    const subdomain = this.parseSubdomain(host);
    return subdomain ?? undefined;
  }

  /**
   * Parses the leftmost label from a Host header value.
   *
   * Rules:
   * - Strip port suffix first
   * - At least 2 labels must exist (subdomain + domain)
   * - Skip "www" and "api" as they are platform-level, not tenant subdomains
   * - Skip bare IP addresses
   */
  private parseSubdomain(host: string): string | null {
    const PLATFORM_LABELS = new Set(['www', 'api', 'admin']);

    const hostWithoutPort = host.split(':')[0] ?? '';
    const labels = hostWithoutPort.split('.');

    // Need at least: subdomain.domain.tld
    if (labels.length < 3) return null;

    // Reject IP addresses
    if (/^\d+$/.test(labels[0] ?? '')) return null;

    const subdomain = labels[0] ?? '';
    if (PLATFORM_LABELS.has(subdomain)) return null;

    return subdomain || null;
  }
}
