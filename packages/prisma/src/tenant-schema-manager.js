"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TenantSchemaManager = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
/**
 * Validates that a schema name is safe to interpolate directly into SQL.
 *
 * Schema names are derived from Tenant.id (UUID with dashes stripped), so they
 * should always pass — but we validate defensively to prevent any SQL injection
 * if the code is ever called with user-supplied input.
 */
function assertSafeSchemaName(name) {
    if (!/^[a-z][a-z0-9_]{0,62}$/.test(name)) {
        throw new Error(`Unsafe schema name "${name}". Must match /^[a-z][a-z0-9_]{0,62}$/`);
    }
}
class TenantSchemaManager {
    constructor(prisma) {
        this.prisma = prisma;
        // Resolve relative to this file at runtime
        const sqlPath = (0, node_path_1.join)(__dirname, '../../prisma/tenant-schema.sql');
        this.sqlTemplate = (0, node_fs_1.readFileSync)(sqlPath, 'utf8');
    }
    /**
     * Derives a safe PostgreSQL schema name from a tenant UUID.
     *
     * e.g. "550e8400-e29b-41d4-a716-446655440000" → "tenant_550e8400e29b41d4a716446655440000"
     */
    static schemaNameFromId(tenantId) {
        return `tenant_${tenantId.replace(/-/g, '')}`;
    }
    /**
     * Returns true if the PostgreSQL schema already exists.
     */
    async schemaExists(schemaName) {
        assertSafeSchemaName(schemaName);
        const result = await this.prisma.$queryRaw `
      SELECT EXISTS (
        SELECT 1 FROM information_schema.schemata
        WHERE schema_name = ${schemaName}
      ) AS "exists"
    `;
        return result[0]?.exists ?? false;
    }
    /**
     * Creates the schema and runs the full DDL template inside a single
     * transaction.  Safe to call multiple times (all statements are IF NOT EXISTS).
     */
    async provisionSchema(schemaName) {
        assertSafeSchemaName(schemaName);
        const sql = this.sqlTemplate.replaceAll('{{schema}}', schemaName);
        // CREATE SCHEMA cannot run in a transaction on some PG versions, so we
        // run it separately first, then run the DDL in a transaction.
        await this.prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
        // Run all DDL statements in one shot.  $executeRawUnsafe accepts a multi-
        // statement string — the PG wire protocol handles it as a single command.
        await this.prisma.$executeRawUnsafe(sql);
    }
    /**
     * Permanently drops the tenant schema and all its tables.
     * Only called when a tenant account is fully deleted (not suspended).
     *
     * ⚠️  IRREVERSIBLE — always back up before calling in production.
     */
    async dropSchema(schemaName) {
        assertSafeSchemaName(schemaName);
        await this.prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    }
}
exports.TenantSchemaManager = TenantSchemaManager;
//# sourceMappingURL=tenant-schema-manager.js.map