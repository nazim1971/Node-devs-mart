// Public schema Prisma client + generated types
export { PrismaClient, Prisma } from '@prisma/client';
export type {
  Tenant,
  TenantUser,
  RefreshToken,
  Platform,
  PlatformAdmin,
  PlatformAdminRefreshToken,
  TenantLog,
} from '@prisma/client';
export type { TenantPlan, TenantStatus, UserRole, LogLevel } from '@prisma/client';

// Tenant schema utilities
export { TenantSchemaManager } from './tenant-schema-manager';
export { getTenantClient, disconnectAllTenantClients } from './tenant-client-factory';
