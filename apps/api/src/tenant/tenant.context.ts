import { AsyncLocalStorage } from 'node:async_hooks';

import type { Tenant } from '@mart/prisma';

/**
 * Shape of the per-request tenant context stored in AsyncLocalStorage.
 * Every async operation spawned after TenantMiddleware runs inherits this store
 * transparently — no prop-drilling or request-scoped injection needed.
 */
export interface TenantStore {
  /** Full Tenant row from the public schema */
  tenant: Tenant;
  /** Derived PostgreSQL schema name, e.g. "tenant_550e8400e29b41d4..." */
  schemaName: string;
}

/**
 * Module-level singleton.  A single AsyncLocalStorage instance is safe to
 * share across the whole process — each request gets its own isolated store.
 */
export const tenantStorage = new AsyncLocalStorage<TenantStore>();

/**
 * Convenience helper: returns the active TenantStore for the current async
 * context, or undefined if no tenant middleware has run (e.g. health checks,
 * platform-admin routes).
 */
export function getTenantStore(): TenantStore | undefined {
  return tenantStorage.getStore();
}

/**
 * Same as getTenantStore() but throws if no context is active.
 * Use this inside services that must never run outside a tenant request.
 */
export function requireTenantStore(): TenantStore {
  const store = tenantStorage.getStore();
  if (!store) {
    throw new Error('No active tenant context. Ensure TenantMiddleware is applied to this route.');
  }
  return store;
}
