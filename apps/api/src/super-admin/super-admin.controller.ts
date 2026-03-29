import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import type { PlatformAdminJwtPayload } from '@mart/types';

import { CurrentPlatformAdmin } from './decorators/current-platform-admin.decorator';
import { LoginPlatformAdminDto } from './dto/login-platform-admin.dto';
import { LogQueryDto } from './dto/log-query.dto';
import { UpdatePlatformSettingsDto } from './dto/platform-settings.dto';
import { RevenueQueryDto } from './dto/revenue-query.dto';
import { SetupPlatformAdminDto } from './dto/setup-platform-admin.dto';
import { SuperAdminRefreshTokenDto } from './dto/super-admin-refresh-token.dto';
import { TenantQueryDto } from './dto/tenant-query.dto';
import { UpdateFeatureFlagsDto } from './dto/update-feature-flags.dto';
import { UpdateTenantPlanDto } from './dto/update-tenant-plan.dto';
import { UpdateTenantStatusDto } from './dto/update-tenant-status.dto';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { SuperAdminService } from './super-admin.service';

/**
 * SuperAdminController
 *
 * All routes are prefixed /super-admin (set in the module).
 * The controller applies SuperAdminGuard at class level, which:
 *   • Skips routes decorated with @Public() (login, refresh, setup)
 *   • Enforces `isSuperAdmin: true` on all other routes
 */
@Controller('super-admin')
@UseGuards(SuperAdminGuard)
export class SuperAdminController {
  constructor(private readonly superAdminService: SuperAdminService) {}

  // ── First-run setup ──────────────────────────────────────────────────────

  /**
   * POST /super-admin/auth/setup
   * Creates the first platform admin.  Returns 403 if one already exists.
   */
  @Public()
  @Post('auth/setup')
  setup(@Body() dto: SetupPlatformAdminDto) {
    return this.superAdminService.setup(dto);
  }

  // ── Authentication ───────────────────────────────────────────────────────

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('auth/login')
  login(@Body() dto: LoginPlatformAdminDto) {
    return this.superAdminService.login(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('auth/refresh')
  refresh(@Body() dto: SuperAdminRefreshTokenDto) {
    return this.superAdminService.refreshToken(dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('auth/logout')
  logout(@CurrentPlatformAdmin() admin: PlatformAdminJwtPayload) {
    return this.superAdminService.logout(admin.sub);
  }

  @Get('auth/me')
  getMe(@CurrentPlatformAdmin() admin: PlatformAdminJwtPayload) {
    return this.superAdminService.getMe(admin.sub);
  }

  // ── Tenant management ────────────────────────────────────────────────────

  @Get('tenants')
  listTenants(@Query() query: TenantQueryDto): Promise<unknown> {
    return this.superAdminService.listTenants(query);
  }

  @Get('tenants/:id')
  getTenant(@Param('id') id: string): Promise<unknown> {
    return this.superAdminService.getTenant(id);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('tenants/:id/status')
  updateTenantStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTenantStatusDto,
  ): Promise<unknown> {
    return this.superAdminService.updateTenantStatus(id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('tenants/:id/plan')
  updateTenantPlan(@Param('id') id: string, @Body() dto: UpdateTenantPlanDto): Promise<unknown> {
    return this.superAdminService.updateTenantPlan(id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('tenants/:id/feature-flags')
  updateFeatureFlags(
    @Param('id') id: string,
    @Body() dto: UpdateFeatureFlagsDto,
  ): Promise<unknown> {
    return this.superAdminService.updateFeatureFlags(id, dto);
  }

  // ── Revenue ──────────────────────────────────────────────────────────────

  @Get('revenue')
  getRevenue(@Query() query: RevenueQueryDto): Promise<unknown> {
    return this.superAdminService.getRevenue(query);
  }

  // ── Platform settings ────────────────────────────────────────────────────

  @Get('platform/settings')
  getPlatformSettings(): Promise<unknown> {
    return this.superAdminService.getPlatformSettings();
  }

  @Put('platform/settings')
  updatePlatformSettings(@Body() dto: UpdatePlatformSettingsDto): Promise<unknown> {
    return this.superAdminService.updatePlatformSettings(dto);
  }

  // ── Logs ─────────────────────────────────────────────────────────────────

  /** All logs across every tenant (platform-wide view). */
  @Get('logs')
  getLogs(@Query() query: LogQueryDto): Promise<unknown> {
    return this.superAdminService.getLogs(query);
  }

  /** Logs scoped to a single tenant. */
  @Get('logs/:tenantId')
  getTenantLogs(
    @Param('tenantId') tenantId: string,
    @Query() query: LogQueryDto,
  ): Promise<unknown> {
    return this.superAdminService.getTenantLogs(tenantId, query);
  }
}
