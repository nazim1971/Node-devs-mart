"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTenantClient = getTenantClient;
exports.disconnectAllTenantClients = disconnectAllTenantClients;
const client_1 = require("@prisma/client");
/**
 * Per-tenant PrismaClient factory with an in-process LRU-style cache.
 *
 * ── Why a separate client per tenant? ────────────────────────────────────────
 * Prisma resolves unqualified table names via PostgreSQL's `search_path`.
 * Appending `?schema=<schemaName>` to the connection URL tells pg to set
 * `search_path = <schemaName>` at connect time, so bare `SELECT * FROM products`
 * resolves to `tenant_abc123.products` automatically.
 *
 * This means we cannot share a single PrismaClient instance across tenants —
 * each client must be wired to exactly one schema.
 *
 * ── Connection count ─────────────────────────────────────────────────────────
 * Each PrismaClient holds a connection pool.  In production, set:
 *   DATABASE_URL="...?schema=...&connection_limit=2&pool_timeout=10"
 * and front Postgres with PgBouncer in transaction-pooling mode to keep the
 * total connection count bounded regardless of tenant count.
 *
 * ── Cache eviction ───────────────────────────────────────────────────────────
 * This implementation keeps clients alive for the process lifetime, which is
 * fine for a moderate number of active tenants (~hundreds).  For thousands of
 * tenants you would add an LRU eviction policy + client.$disconnect() on evict.
 */
const MAX_CACHED_CLIENTS = 200;
// Maintains insertion order so we can evict the oldest client when the cap
// is reached (simple FIFO — good enough without a full LRU heap).
const clientCache = new Map();
/**
 * Returns a cached PrismaClient connected to the given tenant schema.
 * Creates and caches a new client on first call for each schema.
 *
 * @param schemaName - PostgreSQL schema name, e.g. "tenant_550e8400..."
 * @param baseUrl    - DATABASE_URL without the `?schema=` part
 */
function getTenantClient(schemaName, baseUrl) {
    const cached = clientCache.get(schemaName);
    if (cached)
        return cached;
    // Evict oldest entry if we hit the cap
    if (clientCache.size >= MAX_CACHED_CLIENTS) {
        const [oldestKey] = clientCache.keys();
        if (oldestKey) {
            const oldClient = clientCache.get(oldestKey);
            clientCache.delete(oldestKey);
            // Fire-and-forget disconnect to release pool connections gracefully
            void oldClient?.$disconnect();
        }
    }
    // Strip any existing ?schema= from the base URL before appending ours
    const cleanBase = baseUrl.replace(/(\?|&)schema=[^&]*/g, '').replace(/\?$/, '');
    const separator = cleanBase.includes('?') ? '&' : '?';
    const url = `${cleanBase}${separator}schema=${schemaName}&connection_limit=2&pool_timeout=10`;
    const client = new client_1.PrismaClient({
        datasources: { db: { url } },
        // Avoid verbose query logs on every tenant client; rely on the public
        // client's log config set in NestJS PrismaModule (Step 3).
        log: [],
    });
    clientCache.set(schemaName, client);
    return client;
}
/**
 * Gracefully disconnect all cached tenant clients.
 * Call during application shutdown.
 */
async function disconnectAllTenantClients() {
    await Promise.all(Array.from(clientCache.values()).map((c) => c.$disconnect()));
    clientCache.clear();
}
//# sourceMappingURL=tenant-client-factory.js.map