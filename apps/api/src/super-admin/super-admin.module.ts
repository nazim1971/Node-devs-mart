import { Module } from '@nestjs/common';

import { SuperAdminController } from './super-admin.controller';
import { SuperAdminService } from './super-admin.service';

/**
 * SuperAdminModule
 *
 * Provides the platform-level admin surface:
 *  - First-run bootstrap to create the initial super-admin account
 *  - JWT auth with `isSuperAdmin: true` payload (reuses the global JWT secret)
 *  - Tenant list, activate/suspend, plan and feature-flag management
 *  - Platform-wide revenue aggregation across all tenant schemas
 *  - Structured log viewer (TenantLog table in the public schema)
 *  - Platform settings (name, support email, commission rate)
 *
 * No imports needed beyond what AppModule makes globally available
 * (PrismaModule @Global, JwtModule @Global, ConfigModule @Global).
 */
@Module({
  controllers: [SuperAdminController],
  providers: [SuperAdminService],
  exports: [SuperAdminService],
})
export class SuperAdminModule {}
