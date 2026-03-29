import type { ExecutionContext } from '@nestjs/common';
import { createParamDecorator } from '@nestjs/common';

import type { CustomerPayload } from '../customer.types';

/**
 * Injects the decoded customer JWT payload set by CustomerJwtGuard or
 * CustomerOptionalJwtGuard into a controller parameter.
 *
 * @example
 * @Get('me')
 * getMe(@CurrentCustomer() customer: CustomerPayload) { ... }
 *
 * @example — guest-allowed endpoint
 * getCart(@CurrentCustomer() customer: CustomerPayload | null) { ... }
 */
export const CurrentCustomer = createParamDecorator(
  (
    field: keyof CustomerPayload | undefined,
    ctx: ExecutionContext,
  ): CustomerPayload | unknown | null => {
    const request = ctx.switchToHttp().getRequest<{ customer?: CustomerPayload | null }>();
    const customer = request.customer ?? null;
    if (!customer) return null;
    return field ? customer[field] : customer;
  },
);
