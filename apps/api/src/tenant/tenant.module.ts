import { Module } from '@nestjs/common';

import { TenantMiddleware } from './tenant.middleware';

/**
 * TenantModule owns the middleware and any future tenant-scoped providers
 * (e.g. TenantGuard, TenantInterceptor).
 * Registration of TenantMiddleware is done in AppModule.configure().
 */
@Module({
  providers: [TenantMiddleware],
  exports: [TenantMiddleware],
})
export class TenantModule {}
