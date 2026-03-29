import { PrismaClient } from '@prisma/client';
/**
 * Returns a cached PrismaClient connected to the given tenant schema.
 * Creates and caches a new client on first call for each schema.
 *
 * @param schemaName - PostgreSQL schema name, e.g. "tenant_550e8400..."
 * @param baseUrl    - DATABASE_URL without the `?schema=` part
 */
export declare function getTenantClient(schemaName: string, baseUrl: string): PrismaClient;
/**
 * Gracefully disconnect all cached tenant clients.
 * Call during application shutdown.
 */
export declare function disconnectAllTenantClients(): Promise<void>;
//# sourceMappingURL=tenant-client-factory.d.ts.map