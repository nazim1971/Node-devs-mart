import type { PrismaClient } from '@prisma/client';
export declare class TenantSchemaManager {
    private readonly prisma;
    private readonly sqlTemplate;
    constructor(prisma: PrismaClient);
    /**
     * Derives a safe PostgreSQL schema name from a tenant UUID.
     *
     * e.g. "550e8400-e29b-41d4-a716-446655440000" → "tenant_550e8400e29b41d4a716446655440000"
     */
    static schemaNameFromId(tenantId: string): string;
    /**
     * Returns true if the PostgreSQL schema already exists.
     */
    schemaExists(schemaName: string): Promise<boolean>;
    /**
     * Creates the schema and runs the full DDL template inside a single
     * transaction.  Safe to call multiple times (all statements are IF NOT EXISTS).
     */
    provisionSchema(schemaName: string): Promise<void>;
    /**
     * Permanently drops the tenant schema and all its tables.
     * Only called when a tenant account is fully deleted (not suspended).
     *
     * ⚠️  IRREVERSIBLE — always back up before calling in production.
     */
    dropSchema(schemaName: string): Promise<void>;
}
//# sourceMappingURL=tenant-schema-manager.d.ts.map