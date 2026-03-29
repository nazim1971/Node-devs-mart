import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { JwtAccessStrategy } from './strategies/jwt-access.strategy';

/**
 * AuthModule
 *
 * ─ What it does ─────────────────────────────────────────────────────────────
 * Registers the Passport JWT strategy, the global auth + roles guards, and
 * exposes the AuthService for use in other modules (e.g. future WebSocket GW).
 *
 * ─ Global guards ─────────────────────────────────────────────────────────────
 * Both guards are registered as APP_GUARD so they apply to every route.
 * Guard order matters: JwtAuthGuard must run before RolesGuard.
 *
 *   Request → [JwtAuthGuard] → [RolesGuard] → Controller
 *
 * ─ Public routes ─────────────────────────────────────────────────────────────
 * Any route decorated with @Public() skips JwtAuthGuard.
 * RolesGuard short-circuits if no @Roles() metadata is present.
 *
 * ─ JwtModule ─────────────────────────────────────────────────────────────────
 * Intentionally registered without a default secret — both access and refresh
 * tokens are signed with explicit `secret` options in AuthService.issueTokens()
 * and verified with explicit `secret` options in JwtService.verifyAsync().
 * This prevents accidental cross-token-type validation.
 */
@Module({
  imports: [
    JwtModule.register({
      // No global secret — each sign/verify call specifies its own secret
      global: true,
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAccessStrategy,

    // Global guard: authentication (runs first)
    { provide: APP_GUARD, useClass: JwtAuthGuard },

    // Global guard: authorization (runs after auth)
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService, CurrentUser, Public, Roles],
})
export class AuthModule {}
