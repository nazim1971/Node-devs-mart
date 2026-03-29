import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable, UnauthorizedException } from '@nestjs/common';

import { CustomersService } from '../customers.service';
import type { CustomerPayload } from '../customer.types';
import { requireTenantStore } from '../../tenant/tenant.context';

function extractBearerToken(authorization: string | undefined): string | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice(7).trim();
  return token || null;
}

/**
 * CustomerJwtGuard — requires a valid customer JWT.
 * Use on customer-only endpoints (order history, profile, etc.).
 * Use @Public() alongside this to bypass the global JwtAuthGuard.
 */
@Injectable()
export class CustomerJwtGuard implements CanActivate {
  constructor(private readonly customersService: CustomersService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string>; customer?: CustomerPayload }>();

    const token = extractBearerToken(request.headers['authorization']);
    if (!token) {
      throw new UnauthorizedException('Customer authentication required');
    }

    const payload = this.customersService.verifyToken(token);

    const { tenant } = requireTenantStore();
    if (payload.tenantId !== tenant.id) {
      throw new UnauthorizedException('Token issued for a different store');
    }

    request.customer = payload;
    return true;
  }
}
