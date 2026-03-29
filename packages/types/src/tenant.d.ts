import type { TenantPlan, TenantStatus } from './enums';
export interface Tenant {
    id: string;
    name: string;
    subdomain: string;
    customDomain: string | null;
    plan: TenantPlan;
    status: TenantStatus;
    createdAt: Date;
    updatedAt: Date;
}
/**
 * Injected into every request via TenantMiddleware (Step 3).
 * Available on `request.tenant` throughout the NestJS app.
 */
export interface TenantContext {
    tenantId: string;
    /** PostgreSQL schema name, e.g. "tenant_abc123" */
    schema: string;
    subdomain: string;
}
//# sourceMappingURL=tenant.d.ts.map