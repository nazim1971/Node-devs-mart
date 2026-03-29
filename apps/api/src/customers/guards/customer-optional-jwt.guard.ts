import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';

import { CustomersService } from '../customers.service';
import type { CustomerPayload } from '../customer.types';
import { getTenantStore } from '../../tenant/tenant.context';

function extractBearerToken(authorization: string | undefined): string | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice(7).trim();
  return token || null;
}

/**
 * CustomerOptionalJwtGuard — does NOT throw if no token is present.
 *
 * Use on endpoints that support both guest and authenticated customers.
 * Sets request.customer to CustomerPayload if token is valid, null otherwise.
 *
 * Usage pattern:
 *   @Public()                        ← bypass global JwtAuthGuard
 *   @UseGuards(CustomerOptionalJwtGuard)
 *   @Get('/cart')
 *   getCart(@CurrentCustomer() customer: CustomerPayload | null) {}
 */
@Injectable()
export class CustomerOptionalJwtGuard implements CanActivate {
  constructor(private readonly customersService: CustomersService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string>; customer?: CustomerPayload | null }>();

    const token = extractBearerToken(request.headers['authorization']);
    if (!token) {
      request.customer = null;
      return true;
    }

    try {
      const payload = this.customersService.verifyToken(token);
      const store = getTenantStore();
      // Only accept if token belongs to this tenant
      if (store && payload.tenantId === store.tenant.id) {
        request.customer = payload;
      } else {
        request.customer = null;
      }
    } catch {
      // Invalid token → treat as guest (do not throw)
      request.customer = null;
    }

    return true;
  }
}
