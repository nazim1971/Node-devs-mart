import { PrismaClient , getTenantClient, disconnectAllTenantClients, TenantSchemaManager } from '@mart/prisma';
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';


import { getTenantStore } from '../tenant/tenant.context';

/**
 * PrismaService — the central data-access service for the NestJS API.
 *
 * It extends PrismaClient so it can be injected and used directly for
 * public-schema queries (Platform, Tenant, TenantUser, RefreshToken):
 *
 *   constructor(private readonly prisma: PrismaService) {}
 *   await this.prisma.tenant.findMany();   ← public schema
 *
 * For per-tenant operations use forTenant() which returns a separate
 * PrismaClient scoped to the current request's schema:
 *
 *   const db = this.prisma.forTenant();
 *   await db.$queryRaw`SELECT * FROM products`;   ← tenant schema
 *
 * Tenant context
 * ──────────────
 * forTenant() reads from AsyncLocalStorage (populated by TenantMiddleware).
 * It does NOT accept an argument to keep the call-site clean and prevent
 * accidental cross-tenant leaks caused by passing the wrong tenant ID.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(private readonly config: ConfigService) {
    const databaseUrl = config.getOrThrow<string>('DATABASE_URL');

    super({
      datasources: { db: { url: databaseUrl } },
      log:
        config.get<string>('NODE_ENV') === 'development'
          ? [
              { level: 'query', emit: 'stdout' },
              { level: 'info', emit: 'stdout' },
              { level: 'warn', emit: 'stdout' },
              { level: 'error', emit: 'stdout' },
            ]
          : [
              { level: 'warn', emit: 'stdout' },
              { level: 'error', emit: 'stdout' },
            ],
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Public-schema Prisma client connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await disconnectAllTenantClients();
    this.logger.log('All Prisma clients disconnected');
  }

  // ── Tenant-scoped client ──────────────────────────────────────────────────

  /**
   * Returns the PrismaClient connected to the current request's tenant schema.
   *
   * Throws if TenantMiddleware has not set a context for this request.
   * This is intentional — it prevents accidental cross-tenant data access.
   */
  forTenant(): PrismaClient {
    const store = getTenantStore();
    if (!store) {
      throw new Error(
        'PrismaService.forTenant() called outside a tenant request context. ' +
          'Ensure TenantMiddleware runs before this service method.',
      );
    }

    const baseUrl = this.config.getOrThrow<string>('DATABASE_URL');
    return getTenantClient(store.schemaName, baseUrl);
  }

  // ── Schema management ─────────────────────────────────────────────────────

  /**
   * Returns a TenantSchemaManager bound to the public-schema client.
   * Use this to provision or validate a tenant's PostgreSQL schema.
   *
   *   await this.prisma.schemaManager.provisionSchema(schemaName);
   */
  get schemaManager(): TenantSchemaManager {
    // Cast: TenantSchemaManager accepts PrismaClient; `this` IS-A PrismaClient
    return new TenantSchemaManager(this as unknown as PrismaClient);
  }
}
