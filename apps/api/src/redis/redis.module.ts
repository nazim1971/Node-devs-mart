import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * RedisModule — provides a shared ioredis client throughout the app.
 *
 * Decorated @Global() so any module can inject REDIS_CLIENT without
 * importing RedisModule explicitly.
 *
 * BullMQ manages its own internal Redis connections via @nestjs/bullmq;
 * this client is for direct cache/store operations (cart, rate-limit keys).
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis => {
        return new Redis({
          host: config.getOrThrow<string>('REDIS_HOST'),
          port: config.get<number>('REDIS_PORT', 6379),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          lazyConnect: false,
          maxRetriesPerRequest: 3,
          retryStrategy: (times: number) => Math.min(times * 150, 3_000),
          enableReadyCheck: true,
        });
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
