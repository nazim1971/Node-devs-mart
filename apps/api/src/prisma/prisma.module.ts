import { Global, Module } from '@nestjs/common';

import { PrismaService } from './prisma.service';

/**
 * @Global() — makes PrismaService available for injection in every module
 * without needing to import PrismaModule explicitly.  This is the standard
 * NestJS pattern for cross-cutting infrastructure services.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
