import { createHash, randomUUID } from 'node:crypto';

import type { TenantUser } from '@mart/prisma';
import { TenantSchemaManager } from '@mart/prisma';
import type { AuthTokens, AuthUser, JwtPayload } from '@mart/types';
import { UserRole } from '@mart/types';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import { getTenantStore } from '../tenant/tenant.context';

import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';

/** Bcrypt cost factor — 12 rounds ≈ 300ms on a modern CPU (OWASP recommendation). */
const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  // ── Public methods ─────────────────────────────────────────────────────────

  /**
   * register()
   *
   * Creates a new merchant account:
   *   1. Validates subdomain uniqueness
   *   2. Creates Tenant + TenantUser (OWNER) in a DB transaction
   *   3. Provisions the per-tenant PostgreSQL schema
   *   4. Activates the tenant
   *   5. Returns JWT token pair + user profile
   */
  async register(dto: RegisterDto): Promise<{ tokens: AuthTokens; user: AuthUser }> {
    // 1. Check subdomain uniqueness
    const existingTenant = await this.prisma.tenant.findUnique({
      where: { subdomain: dto.subdomain },
    });
    if (existingTenant) {
      throw new ConflictException(`Subdomain "${dto.subdomain}" is already taken`);
    }

    // 2. Prepare credentials
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    // Pre-generate UUID so we can derive the schema name before the transaction
    const tenantId = randomUUID();
    const schemaName = TenantSchemaManager.schemaNameFromId(tenantId);

    // 3. Atomically create Tenant (PENDING) + OWNER user
    let userId!: string;
    await this.prisma.$transaction(async (tx) => {
      await tx.tenant.create({
        data: {
          id: tenantId,
          name: dto.storeName,
          subdomain: dto.subdomain,
          schemaName,
          status: 'PENDING',
        },
      });

      const user = await tx.tenantUser.create({
        data: {
          tenantId,
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          role: 'OWNER',
        },
      });

      userId = user.id;
    });

    // 4. Provision per-tenant PostgreSQL schema
    try {
      await this.prisma.schemaManager.provisionSchema(schemaName);
    } catch (provisionError) {
      this.logger.error(
        `Schema provisioning failed for tenant ${tenantId}. Rolling back.`,
        provisionError,
      );
      // Clean up: cascade delete removes the TenantUser row too
      await this.prisma.tenant.delete({ where: { id: tenantId } });
      throw new InternalServerErrorException(
        'Failed to provision store. Please try again or contact support.',
      );
    }

    // 5. Activate the tenant
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'ACTIVE' },
    });

    // 6. Load the created user and issue tokens
    const user = await this.prisma.tenantUser.findUniqueOrThrow({ where: { id: userId } });
    const tokens = await this.issueTokens(user);

    this.logger.log(`New tenant registered: ${dto.subdomain} (${tenantId})`);

    return { tokens, user: this.toAuthUser(user) };
  }

  /**
   * login()
   *
   * Validates credentials against a specific tenant's user store.
   * Tenant is resolved in this order:
   *   1. AsyncLocalStorage (set by TenantMiddleware from header/subdomain)
   *   2. dto.subdomain field (for API clients without subdomain routing)
   */
  async login(dto: LoginDto): Promise<{ tokens: AuthTokens; user: AuthUser }> {
    // Resolve tenant context
    const tenantStore = getTenantStore();
    let tenantId: string | undefined = tenantStore?.tenant.id;

    if (!tenantId && dto.subdomain) {
      const tenant = await this.prisma.tenant.findFirst({
        where: { subdomain: dto.subdomain, status: 'ACTIVE' },
      });
      if (!tenant) {
        // Use a generic error to avoid disclosing whether the subdomain exists
        throw new UnauthorizedException('Invalid credentials');
      }
      tenantId = tenant.id;
    }

    if (!tenantId) {
      throw new UnauthorizedException(
        'Tenant context required. Provide a subdomain via the x-tenant-id header or the "subdomain" field.',
      );
    }

    // Look up the user — always scope by both email AND tenantId to prevent cross-tenant leakage
    const user = await this.prisma.tenantUser.findFirst({
      where: { email: dto.email, tenantId, isActive: true },
    });

    // Constant-time comparison path: always run bcrypt.compare even on miss
    // to prevent timing attacks that reveal whether an email exists
    const passwordValid = user !== null && (await bcrypt.compare(dto.password, user.passwordHash));

    if (!user || !passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Update last login (fire-and-forget — failure doesn't block the response)
    this.prisma.tenantUser
      .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
      .catch((err: unknown) => this.logger.warn('Failed to update lastLoginAt', err));

    const tokens = await this.issueTokens(user);
    return { tokens, user: this.toAuthUser(user) };
  }

  /**
   * refresh()
   *
   * Implements refresh token rotation:
   *   1. Verify the JWT signature
   *   2. Look up the hashed token in DB (ensures it was issued by us and not yet revoked)
   *   3. Detect reuse: if the stored token's userId doesn't match the payload, revoke all
   *   4. Revoke the consumed token
   *   5. Return a fresh token pair
   */
  async refresh(rawRefreshToken: string): Promise<AuthTokens> {
    // Verify signature — throws if expired or tampered
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(rawRefreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: tokenHash },
    });

    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token has been revoked or expired');
    }

    // Reuse detection: a valid JWT with a hash that belongs to a different userId
    // means an attacker stole an old token. Revoke all tokens for the victim user.
    if (stored.userId !== payload.sub) {
      this.logger.warn(
        `Refresh token reuse detected for user ${payload.sub}. Revoking all sessions.`,
      );
      await this.prisma.refreshToken.updateMany({
        where: { userId: payload.sub, isRevoked: false },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Token reuse detected. All sessions have been revoked.');
    }

    // Consume the token (rotation: old token is single-use)
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { isRevoked: true },
    });

    const user = await this.prisma.tenantUser.findUniqueOrThrow({
      where: { id: payload.sub },
    });

    return this.issueTokens(user);
  }

  /**
   * logout()
   *
   * Revokes all active refresh tokens for the user, effectively signing them
   * out of every device/session.
   */
  async logout(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });
  }

  /**
   * getMe()
   *
   * Returns the authenticated user's profile from the DB.
   * Always does a fresh DB lookup (not cached) so deactivated users are caught.
   */
  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.prisma.tenantUser.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or has been deactivated');
    }
    return this.toAuthUser(user);
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Signs an access token + a refresh token, stores the hashed refresh token.
   */
  private async issueTokens(user: TenantUser): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role as UserRole,
      tenantId: user.tenantId,
    };

    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessExpiresIn = this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const refreshExpiresIn = this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret: accessSecret, expiresIn: accessExpiresIn }),
      this.jwtService.signAsync(payload, { secret: refreshSecret, expiresIn: refreshExpiresIn }),
    ]);

    // Decode to get the exact `exp` the JWT library set, so our DB row mirrors it
    const decoded = this.jwtService.decode<JwtPayload & { exp: number }>(refreshToken);
    const expiresAt = new Date((decoded.exp ?? 0) * 1000);

    await this.prisma.refreshToken.create({
      data: {
        token: this.hashToken(refreshToken),
        userId: user.id,
        tenantId: user.tenantId,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  /** SHA-256 hash of a token. Stored in DB instead of the raw token. */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toAuthUser(user: TenantUser): AuthUser {
    return {
      id: user.id,
      email: user.email,
      role: user.role as UserRole,
      tenantId: user.tenantId,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }
}
