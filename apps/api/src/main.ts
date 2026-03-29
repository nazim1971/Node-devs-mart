import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import { VersioningType, ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      // Trust the first proxy hop so req.ip / req.hostname are correct
      // when running behind Nginx or a cloud load balancer.
      trustProxy: true,
    }),
    {
      // Capture raw request body bytes BEFORE JSON parsing.
      // Required for Stripe webhook HMAC signature verification.
      // Access via req.rawBody (Buffer) in controllers.
      rawBody: true,
    },
  );

  const config = app.get(ConfigService);
  const env = config.getOrThrow<string>('NODE_ENV');
  const port = config.get<number>('PORT', 3001);
  const apiPrefix = config.get<string>('API_PREFIX', 'api');

  // ── File uploads ──────────────────────────────────────────────────────────
  // Register @fastify/multipart so controllers can call req.file() / req.parts().
  // The 10 MB limit is enforced here as a hard cap; ImageService also validates.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await app.register(multipart as any, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });
  // ── Form-encoded body parser (SSLCommerz IPN) ──────────────────────────
  // Fastify doesn't handle application/x-www-form-urlencoded by default.
  // We capture the raw body as a Buffer so PaymentsService can parse + validate it.
  app
    .getHttpAdapter()
    .getInstance()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'buffer' },
      (_req: unknown, body: Buffer, done: (err: null, body: Buffer) => void) => {
        done(null, body);
      },
    );
  // ── Security ─────────────────────────────────────────────────────────────
  // @fastify/helmet sets a secure set of HTTP response headers.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await app.register(helmet as any, {
    contentSecurityPolicy: env === 'production', // only enforce CSP in prod
  });

  // ── CORS ─────────────────────────────────────────────────────────────────
  const corsOrigins = config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-tenant-id',
      'stripe-signature',
      'x-order-id',
      'x-cart-id',
    ],
    credentials: true,
  });

  // ── Global prefix + URI versioning ────────────────────────────────────────
  // Routes look like: /api/v1/products
  // /health is excluded from the prefix so it stays at /health for monitors.
  app.setGlobalPrefix(apiPrefix, {
    exclude: ['health'],
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // ── Validation ────────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      // Strip properties not listed in the DTO class
      whitelist: true,
      // Reject requests that send extra properties
      forbidNonWhitelisted: true,
      // Auto-transform plain objects into DTO instances and primitives
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Start ─────────────────────────────────────────────────────────────────
  await app.listen(port, '0.0.0.0');

  logger.log(`Environment : ${env}`);
  logger.log(`API         : http://0.0.0.0:${port}/${apiPrefix}/v1`);
  logger.log(`Health      : http://0.0.0.0:${port}/health`);
}

void bootstrap();
