import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';

import type { CustomerPayload, CustomerProfile } from './customer.types';
import { CustomersService } from './customers.service';
import { CurrentCustomer } from './decorators/current-customer.decorator';
import { LoginCustomerDto } from './dto/login-customer.dto';
import { RegisterCustomerDto } from './dto/register-customer.dto';
import { CustomerJwtGuard } from './guards/customer-jwt.guard';

@Public() // All customer routes bypass the global staff JwtAuthGuard
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  /**
   * POST /customers/register
   * Register a new storefront customer account.
   * Returns a customer JWT on success.
   */
  @Post('register')
  async register(
    @Body() dto: RegisterCustomerDto,
  ): Promise<{ customer: CustomerProfile; token: string }> {
    return this.customersService.register(dto);
  }

  /**
   * POST /customers/login
   * Login with email + password.
   * Returns a customer JWT (30-day expiry).
   */
  @Post('login')
  async login(
    @Body() dto: LoginCustomerDto,
  ): Promise<{ customer: CustomerProfile; token: string }> {
    return this.customersService.login(dto);
  }

  /**
   * GET /customers/me
   * Returns the authenticated customer's profile.
   * Requires: Authorization: Bearer <customerJwt>
   */
  @Get('me')
  @UseGuards(CustomerJwtGuard)
  async me(@CurrentCustomer() customer: CustomerPayload): Promise<CustomerProfile> {
    return this.customersService.findById(customer.sub);
  }
}
