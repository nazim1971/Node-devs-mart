import type { UserRole } from './enums';
export interface JwtPayload {
    /** Subject — user ID */
    sub: string;
    email: string;
    role: UserRole;
    tenantId: string;
    iat?: number;
    exp?: number;
}
/** JWT payload for platform-level super-admin accounts. */
export interface PlatformAdminJwtPayload {
    /** Subject — PlatformAdmin.id */
    sub: string;
    email: string;
    /** Discriminator — always true for super-admin tokens. */
    isSuperAdmin: true;
    iat?: number;
    exp?: number;
}
export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}
export interface AuthUser {
    id: string;
    email: string;
    role: UserRole;
    tenantId: string;
    firstName: string;
    lastName: string;
}
/** Public profile returned for platform-admin accounts. */
export interface PlatformAdminUser {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    lastLoginAt: Date | null;
}
//# sourceMappingURL=auth.d.ts.map