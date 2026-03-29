import type { UserRole } from '@mart/types';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';

import { AnalyticsService } from './analytics.service';
import type { DashboardData } from './analytics.types';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { TrackEventDto } from './dto/track-event.dto';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  // ── Public: event ingestion ────────────────────────────────────────────────

  /**
   * POST /api/v1/analytics/events
   *
   * Accepts events from the storefront (server-to-server) and optionally from
   * trusted browser clients.  No auth required — rate-limited by the global
   * ThrottlerGuard (200 req/min per IP).
   */
  @Public()
  @Post('events')
  @HttpCode(HttpStatus.NO_CONTENT)
  async trackEvent(
    @Body() dto: TrackEventDto,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @Req() _req: FastifyRequest,
  ): Promise<void> {
    await this.analyticsService.trackEvent(dto);
  }

  // ── Admin: dashboard data ──────────────────────────────────────────────────

  /**
   * GET /api/v1/analytics/dashboard
   *
   * Returns all dashboard widgets in a single call.  Queries run in parallel
   * so the response time is bounded by the slowest single query.
   *
   * Requires OWNER or MANAGER role.
   */
  @Get('dashboard')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  async getDashboard(@Query() query: DashboardQueryDto): Promise<DashboardData> {
    return this.analyticsService.getDashboard(query);
  }
}
