import type { AuthTokens, AuthUser, JwtPayload } from '@mart/types';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
  Version,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ── Public endpoints ───────────────────────────────────────────────────────

  /**
   * POST /api/v1/auth/register
   *
   * Creates a new merchant account, provisions the tenant schema,
   * and returns a JWT pair so the user is immediately logged in.
   */
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto): Promise<{ tokens: AuthTokens; user: AuthUser }> {
    return this.authService.register(dto);
  }

  /**
   * POST /api/v1/auth/login
   *
   * Rate-limited to 5 requests per minute per IP.
   * Tenant must be identified via subdomain / x-tenant-id header or dto.subdomain.
   */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto): Promise<{ tokens: AuthTokens; user: AuthUser }> {
    return this.authService.login(dto);
  }

  /**
   * POST /api/v1/auth/refresh
   *
   * Exchanges a valid refresh token for a new token pair (rotation).
   * The old refresh token is revoked immediately after use.
   */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokens> {
    return this.authService.refresh(dto.refreshToken);
  }

  // ── Authenticated endpoints ────────────────────────────────────────────────

  /**
   * POST /api/v1/auth/logout
   *
   * Revokes all refresh tokens for the authenticated user (all device sessions).
   */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@CurrentUser('sub') userId: string): Promise<void> {
    await this.authService.logout(userId);
  }

  /**
   * GET /api/v1/auth/me
   *
   * Returns the authenticated user's profile (fresh DB lookup).
   */
  @Get('me')
  @Version('1')
  async me(@CurrentUser() user: JwtPayload): Promise<AuthUser> {
    return this.authService.getMe(user.sub);
  }
}
