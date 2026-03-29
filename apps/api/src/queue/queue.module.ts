import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AnalyticsModule } from '../analytics/analytics.module';

import { PostPaymentProcessor } from './processors/post-payment.processor';
import { POST_PAYMENT_QUEUE } from './queue.constants';

/**
 * QueueModule registers the BullMQ root connection and the post-payment queue.
 *
 * BullMQ maintains its own Redis connection pool separate from the ioredis
 * client in RedisModule — this is intentional and recommended by the BullMQ
 * authors so queue operations don't share connections with cache operations.
 *
 * Exports BullModule so PaymentsModule can inject the queue via @InjectQueue().
 */
@Module({
  imports: [
    // ── Root connection ───────────────────────────────────────────────────
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.getOrThrow<string>('REDIS_HOST'),
          port: config.get<number>('REDIS_PORT', 6379),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          // Dedicated connection for queues — isolated from cache operations
          maxRetriesPerRequest: null, // required for BullMQ
          enableReadyCheck: false,
        },
      }),
    }),

    // ── Post-payment queue ────────────────────────────────────────────────
    BullModule.registerQueue({
      name: POST_PAYMENT_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5_000, // 5s, 25s, 125s
        },
        removeOnComplete: { count: 500 }, // keep last 500 completed jobs
        removeOnFail: { count: 200 }, // keep last 200 failed jobs for inspection
      },
    }),

    // ── AnalyticsModule provides AnalyticsService to PostPaymentProcessor ─
    AnalyticsModule,
  ],
  providers: [PostPaymentProcessor],
  exports: [BullModule],
})
export class QueueModule {}
