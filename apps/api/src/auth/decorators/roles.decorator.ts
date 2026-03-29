import type { UserRole } from '@mart/types';
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Attach required roles to a route or controller.
 * RolesGuard reads this metadata and compares against request.user.role.
 *
 * @example
 * @Roles(UserRole.OWNER, UserRole.MANAGER)
 * @Get('settings')
 */
export const Roles = (...roles: UserRole[]): ReturnType<typeof SetMetadata> =>
  SetMetadata(ROLES_KEY, roles);
