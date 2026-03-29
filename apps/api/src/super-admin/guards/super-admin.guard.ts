import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';

/**
 * SuperAdminGuard
 *
 * Applied at controller class level on all super-admin routes.
 * Ensures the authenticated principal is a platform-level admin
 * (JWT payload carries `isSuperAdmin: true`).
 *
 * Works in concert with the global JwtAuthGuard:
 *   Request → [JwtAuthGuard] → [RolesGuard] → [SuperAdminGuard] → Controller
 *
 * Routes decorated with @Public() bypass both JwtAuthGuard AND this guard
 * (used for the login / setup endpoints within the super-admin controller).
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Honour the @Public() decorator — skip the check on public routes
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{ user?: Record<string, unknown> }>();

    if (!request.user?.isSuperAdmin) {
      throw new ForbiddenException('Platform super-admin access required');
    }

    return true;
  }
}
