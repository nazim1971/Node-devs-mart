import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { PlatformAdminJwtPayload } from '@mart/types';

/**
 * @CurrentPlatformAdmin()
 *
 * Extracts the decoded super-admin JWT payload from the request.
 * Safe to use only on routes protected by SuperAdminGuard.
 *
 * @example
 *   @Get('auth/me')
 *   getMe(@CurrentPlatformAdmin() admin: PlatformAdminJwtPayload) { ... }
 */
export const CurrentPlatformAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PlatformAdminJwtPayload => {
    const request = ctx.switchToHttp().getRequest<{ user: PlatformAdminJwtPayload }>();
    return request.user;
  },
);
