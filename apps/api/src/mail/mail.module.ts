import { Global, Module } from '@nestjs/common';

import { MailService } from './mail.service';

/**
 * @Global() — MailService is injectable everywhere without importing MailModule.
 * This mirrors the pattern already used by PrismaModule and RedisModule.
 */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
