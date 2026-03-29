import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
  HealthCheckError,
  HealthIndicatorResult,
} from '@nestjs/terminus';

import { Public } from '../auth/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

/**
 * HealthController
 *
 * Exposed at GET /health (excluded from global prefix and versioning).
 * Used by load balancers, Docker health checks, and uptime monitors.
 *
 * Response shape (200 OK — all healthy):
 * {
 *   "status": "ok",
 *   "info":  { "database": { "status": "up" } },
 *   "error": {},
 *   "details": { "database": { "status": "up" } }
 * }
 *
 * Response shape (503 Service Unavailable — degraded):
 * {
 *   "status": "error",
 *   "info":  {},
 *   "error": { "database": { "status": "down", "message": "..." } },
 *   "details": { "database": { "status": "down", "message": "..." } }
 * }
 */
@Public()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @HealthCheck()
  check(): Promise<HealthCheckResult> {
    return this.health.check([(): Promise<HealthIndicatorResult> => this.databaseIndicator()]);
  }

  // ── Indicators ─────────────────────────────────────────────────────────────

  private async databaseIndicator(): Promise<HealthIndicatorResult> {
    try {
      // Lightweight ping against the public schema connection pool
      await this.prisma.$queryRaw<[{ result: number }]>`SELECT 1 AS result`;
      return { database: { status: 'up' } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new HealthCheckError('Database unreachable', {
        database: { status: 'down', message },
      });
    }
  }
}
