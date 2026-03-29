import { createHash } from 'node:crypto';

import type { PlatformAdmin } from '@mart/prisma';
import { Prisma } from '@mart/prisma';
import type { AuthTokens, PlatformAdminJwtPayload, PlatformAdminUser } from '@mart/types';
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';

import type { LoginPlatformAdminDto } from './dto/login-platform-admin.dto';
import type { LogQueryDto } from './dto/log-query.dto';
import type { UpdatePlatformSettingsDto } from './dto/platform-settings.dto';
import type { RevenueQueryDto } from './dto/revenue-query.dto';
import type { SetupPlatformAdminDto } from './dto/setup-platform-admin.dto';
import type { SuperAdminRefreshTokenDto } from './dto/super-admin-refresh-token.dto';
import type { TenantQueryDto } from './dto/tenant-query.dto';
import type { UpdateFeatureFlagsDto } from './dto/update-feature-flags.dto';
import type { UpdateTenantPlanDto } from './dto/update-tenant-plan.dto';
import type { UpdateTenantStatusDto } from './dto/update-tenant-status.dto';

/** Regex that validates schema names produced by TenantSchemaManager.schemaNameFromId(). */
const SAFE_SCHEMA_NAME_RE = /^[a-z][a-z0-9_]{0,62}$/;

/** bcrypt cost factor — matches the tenant auth service. */
const BCRYPT_ROUNDS = 12;

interface TenantRevenue {
  tenantId: string;
  name: string;
  subdomain: string;
  plan: string;
  status: string;
  revenue: number;
  orderCount: number;
}

@Injectable()
export class SuperAdminService {
  private readonly logger = new Logger(SuperAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  // ── First-run bootstrap ────────────────────────────────────────────────────

  /**
   * setup()
   *
   * Creates the very first PlatformAdmin account.
   * Returns 403 if any PlatformAdmin already exists — prevents accidental
   * re-provisioning on a live platform.
   */
  async setup(
    dto: SetupPlatformAdminDto,
  ): Promise<{ tokens: AuthTokens; admin: PlatformAdminUser }> {
    const count = await this.prisma.platformAdmin.count();
    if (count > 0) {
      throw new ForbiddenException(
        'A platform admin account already exists. Use the login endpoint.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const admin = await this.prisma.platformAdmin.create({
      data: {
        email: dto.email.toLowerCase().trim(),
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
      },
    });

    await this.writeLog(
      null,
      'INFO',
      'First platform admin account created during setup',
      'SuperAdminService',
    );

    const tokens = await this.issueAdminTokens(admin);
    this.logger.log(`Platform admin bootstrapped: ${admin.email}`);
    return { tokens, admin: this.toAdminUser(admin) };
  }

  // ── Authentication ─────────────────────────────────────────────────────────

  async login(
    dto: LoginPlatformAdminDto,
  ): Promise<{ tokens: AuthTokens; admin: PlatformAdminUser }> {
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // Constant-time comparison to prevent user enumeration via timing
    const dummyHash = '$2b$12$invalidhashpadding000000000000000000000000000000000000000';
    const isValid = admin
      ? await bcrypt.compare(dto.password, admin.passwordHash)
      : await bcrypt.compare(dto.password, dummyHash).then(() => false);

    if (!admin || !admin.isActive || !isValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueAdminTokens(admin);
    this.logger.log(`Platform admin login: ${admin.email}`);
    return { tokens, admin: this.toAdminUser(admin) };
  }

  async refreshToken(dto: SuperAdminRefreshTokenDto): Promise<AuthTokens> {
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');

    let payload: PlatformAdminJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<PlatformAdminJwtPayload>(dto.refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!payload.isSuperAdmin) {
      throw new UnauthorizedException('Token is not a super-admin token');
    }

    const tokenHash = createHash('sha256').update(dto.refreshToken).digest('hex');
    const stored = await this.prisma.platformAdminRefreshToken.findFirst({
      where: { token: tokenHash },
    });

    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token has been revoked or expired');
    }

    // Reuse detection: stored.adminId must match the payload subject
    if (stored.adminId !== payload.sub) {
      this.logger.warn(
        `Refresh token reuse detected for super-admin ${payload.sub}. Revoking all sessions.`,
      );
      await this.prisma.platformAdminRefreshToken.updateMany({
        where: { adminId: payload.sub, isRevoked: false },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Token reuse detected. All sessions have been revoked.');
    }

    // Consume (rotation: each refresh token is single-use)
    await this.prisma.platformAdminRefreshToken.update({
      where: { id: stored.id },
      data: { isRevoked: true },
    });

    const admin = await this.prisma.platformAdmin.findUniqueOrThrow({
      where: { id: payload.sub },
    });
    return this.issueAdminTokens(admin);
  }

  async logout(adminId: string): Promise<void> {
    await this.prisma.platformAdminRefreshToken.updateMany({
      where: { adminId, isRevoked: false },
      data: { isRevoked: true },
    });
  }

  async getMe(adminId: string): Promise<PlatformAdminUser> {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or has been deactivated');
    }
    return this.toAdminUser(admin);
  }

  // ── Tenant management ──────────────────────────────────────────────────────

  async listTenants(query: TenantQueryDto): Promise<unknown> {
    const skip = (query.page - 1) * query.limit;

    const where: Prisma.TenantWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.plan) where.plan = query.plan;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { subdomain: { contains: query.search, mode: 'insensitive' } },
        { customDomain: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [tenants, total] = await this.prisma.$transaction([
      this.prisma.tenant.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          subdomain: true,
          customDomain: true,
          plan: true,
          status: true,
          featureFlags: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { users: true } },
        },
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      data: tenants,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getTenant(id: string): Promise<unknown> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true } },
        users: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
          },
        },
      },
    });
    if (!tenant) throw new NotFoundException(`Tenant "${id}" not found`);
    return tenant;
  }

  async updateTenantStatus(id: string, dto: UpdateTenantStatusDto): Promise<unknown> {
    await this.assertTenantExists(id);

    const tenant = await this.prisma.tenant.update({
      where: { id },
      data: { status: dto.status },
    });

    await this.writeLog(id, 'INFO', `Tenant status changed to ${dto.status}`, 'SuperAdminService', {
      reason: dto.reason,
    });
    this.logger.log(`Tenant ${id} status → ${dto.status}`);
    return tenant;
  }

  async updateTenantPlan(id: string, dto: UpdateTenantPlanDto): Promise<unknown> {
    await this.assertTenantExists(id);

    const tenant = await this.prisma.tenant.update({
      where: { id },
      data: { plan: dto.plan },
    });

    await this.writeLog(id, 'INFO', `Tenant plan upgraded to ${dto.plan}`, 'SuperAdminService');
    return tenant;
  }

  async updateFeatureFlags(id: string, dto: UpdateFeatureFlagsDto): Promise<unknown> {
    await this.assertTenantExists(id);

    const current = await this.prisma.tenant.findUniqueOrThrow({
      where: { id },
      select: { featureFlags: true },
    });

    // Deep-merge: incoming flags override existing keys; unlisted keys are preserved
    const merged = {
      ...(current.featureFlags as Record<string, unknown>),
      ...dto.flags,
    };

    const tenant = await this.prisma.tenant.update({
      where: { id },
      data: { featureFlags: merged as Prisma.InputJsonValue },
    });

    await this.writeLog(id, 'INFO', 'Feature flags updated', 'SuperAdminService', {
      flags: dto.flags,
    });
    return tenant;
  }

  // ── Platform-wide revenue ─────────────────────────────────────────────────

  async getRevenue(query: RevenueQueryDto): Promise<{
    totalRevenue: number;
    platformCommission: number;
    commissionRate: number;
    breakdown: TenantRevenue[];
    period: { from: string | null; to: string | null };
  }> {
    const tenants = await this.prisma.tenant.findMany({
      where: { status: { not: 'DELETED' } },
      select: {
        id: true,
        name: true,
        subdomain: true,
        schemaName: true,
        plan: true,
        status: true,
      },
    });

    const breakdown: TenantRevenue[] = [];
    let totalRevenue = 0;

    for (const tenant of tenants) {
      // Defense in depth before interpolating into raw SQL
      if (!SAFE_SCHEMA_NAME_RE.test(tenant.schemaName)) {
        this.logger.warn(
          `Skipping tenant ${tenant.id}: schemaName "${tenant.schemaName}" failed safety check`,
        );
        continue;
      }

      try {
        type RevenueRow = { total: unknown; count: bigint };
        const rows = await this.queryTenantRevenue<RevenueRow>(tenant.schemaName, query);
        const rev = rows[0]?.total != null ? Number(rows[0].total) : 0;
        const orderCount = rows[0]?.count != null ? Number(rows[0].count) : 0;
        totalRevenue += rev;
        breakdown.push({
          tenantId: tenant.id,
          name: tenant.name,
          subdomain: tenant.subdomain,
          plan: tenant.plan,
          status: tenant.status,
          revenue: rev,
          orderCount,
        });
      } catch (err) {
        this.logger.warn(`Revenue query failed for tenant ${tenant.id}: ${(err as Error).message}`);
        breakdown.push({
          tenantId: tenant.id,
          name: tenant.name,
          subdomain: tenant.subdomain,
          plan: tenant.plan,
          status: tenant.status,
          revenue: 0,
          orderCount: 0,
        });
      }
    }

    // Retrieve commission rate from platform settings
    const platform = await this.prisma.platform.findFirst();
    const settings = (platform?.settings ?? {}) as Record<string, unknown>;
    const commissionRate =
      typeof settings.commissionRate === 'number' ? settings.commissionRate : 0;
    const platformCommission = totalRevenue * (commissionRate / 100);

    return {
      totalRevenue,
      platformCommission,
      commissionRate,
      breakdown: breakdown.sort((a, b) => b.revenue - a.revenue),
      period: { from: query.from ?? null, to: query.to ?? null },
    };
  }

  // ── Platform settings ─────────────────────────────────────────────────────

  async getPlatformSettings() {
    const platform = await this.prisma.platform.findFirst();
    if (!platform) throw new NotFoundException('Platform configuration not found');
    return platform;
  }

  async updatePlatformSettings(dto: UpdatePlatformSettingsDto) {
    const platform = await this.prisma.platform.findFirst();
    if (!platform) throw new NotFoundException('Platform configuration not found');

    const currentSettings = (platform.settings ?? {}) as Record<string, unknown>;
    if (dto.commissionRate !== undefined) {
      currentSettings.commissionRate = dto.commissionRate;
    }

    return this.prisma.platform.update({
      where: { id: platform.id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.supportEmail !== undefined && { supportEmail: dto.supportEmail }),
        settings: currentSettings as Prisma.InputJsonValue,
      },
    });
  }

  // ── Logs ──────────────────────────────────────────────────────────────────

  async getLogs(query: LogQueryDto): Promise<unknown> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.TenantLogWhereInput = {};
    if (query.level) where.level = query.level;

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.tenantLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.tenantLog.count({ where }),
    ]);

    return {
      data: logs,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getTenantLogs(tenantId: string, query: LogQueryDto): Promise<unknown> {
    await this.assertTenantExists(tenantId);
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.TenantLogWhereInput = { tenantId };
    if (query.level) where.level = query.level;

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.tenantLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.tenantLog.count({ where }),
    ]);

    return {
      data: logs,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  /**
   * writeLog()
   *
   * Writes a structured log entry to the tenant_logs table.
   * Exported so other services can call it without importing the full module.
   * tenantId = null → platform-level event.
   */
  async writeLog(
    tenantId: string | null,
    level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR',
    message: string,
    context?: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.tenantLog
      .create({
        data: {
          tenantId,
          level,
          message,
          context,
          metadata: (metadata ?? {}) as Prisma.InputJsonValue,
        },
      })
      .catch((err) => {
        // Never let log writing crash the main request
        this.logger.warn(`Failed to write log entry: ${(err as Error).message}`);
      });
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private async queryTenantRevenue<T>(schemaName: string, query: RevenueQueryDto): Promise<T[]> {
    const schemaRef = Prisma.raw(`"${schemaName}"`);
    const fromDate = query.from ? new Date(query.from) : null;
    const toDate = query.to ? new Date(query.to) : null;

    if (fromDate && toDate) {
      return this.prisma.$queryRaw<T[]>`
        SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
        FROM ${schemaRef}."payments"
        WHERE status = 'COMPLETED'
          AND created_at >= ${fromDate}
          AND created_at <= ${toDate}
      `;
    }
    if (fromDate) {
      return this.prisma.$queryRaw<T[]>`
        SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
        FROM ${schemaRef}."payments"
        WHERE status = 'COMPLETED' AND created_at >= ${fromDate}
      `;
    }
    if (toDate) {
      return this.prisma.$queryRaw<T[]>`
        SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
        FROM ${schemaRef}."payments"
        WHERE status = 'COMPLETED' AND created_at <= ${toDate}
      `;
    }
    return this.prisma.$queryRaw<T[]>`
      SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
      FROM ${schemaRef}."payments"
      WHERE status = 'COMPLETED'
    `;
  }

  private async issueAdminTokens(admin: PlatformAdmin): Promise<AuthTokens> {
    const payload: PlatformAdminJwtPayload = {
      sub: admin.id,
      email: admin.email,
      isSuperAdmin: true,
    };

    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessExpiresIn = this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const refreshExpiresIn = this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret: accessSecret, expiresIn: accessExpiresIn }),
      this.jwtService.signAsync(payload, { secret: refreshSecret, expiresIn: refreshExpiresIn }),
    ]);

    // Decode to get the exact `exp` the JWT library assigned
    const refreshPayload = this.jwtService.decode(refreshToken) as { exp: number };
    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');

    await this.prisma.platformAdminRefreshToken.create({
      data: {
        token: tokenHash,
        adminId: admin.id,
        expiresAt: new Date(refreshPayload.exp * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  private toAdminUser(admin: PlatformAdmin): PlatformAdminUser {
    return {
      id: admin.id,
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
      lastLoginAt: admin.lastLoginAt,
    };
  }

  private async assertTenantExists(id: string): Promise<void> {
    const exists = await this.prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException(`Tenant "${id}" not found`);
  }
}
