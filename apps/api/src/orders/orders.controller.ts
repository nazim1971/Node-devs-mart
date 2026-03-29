import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import type { CustomerPayload } from '../customers/customer.types';
import { CurrentCustomer } from '../customers/decorators/current-customer.decorator';
import { CustomerJwtGuard } from '../customers/guards/customer-jwt.guard';
import { CustomerOptionalJwtGuard } from '../customers/guards/customer-optional-jwt.guard';

import { CheckoutDto } from './dto/checkout.dto';
import { OrdersService, type OrderDetail, type OrderSummary } from './orders.service';

@Public() // Bypass global staff JwtAuthGuard — customer auth handled per-endpoint
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /**
   * POST /orders/checkout
   *
   * Supports both authenticated customers and guests.
   *
   * Authenticated:  Authorization: Bearer <customerJwt>
   * Guest:          x-cart-id: <guestCartUUID>  +  guestEmail/guestFirstName/guestLastName in body
   *
   * Returns the created order summary. Payment is initiated in Step 12.
   */
  @Post('checkout')
  @UseGuards(CustomerOptionalJwtGuard)
  async checkout(
    @Body() dto: CheckoutDto,
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') guestCartId: string,
  ): Promise<OrderSummary> {
    return this.ordersService.checkout(dto, customer, guestCartId ?? null);
  }

  /**
   * GET /orders — list authenticated customer's orders.
   * Ordered by most recent first.
   */
  @Get()
  @UseGuards(CustomerJwtGuard)
  async getOrders(@CurrentCustomer() customer: CustomerPayload): Promise<OrderSummary[]> {
    return this.ordersService.getOrders(customer.sub);
  }

  /**
   * GET /orders/:id — order detail with line items.
   * The order must belong to the authenticated customer.
   */
  @Get(':id')
  @UseGuards(CustomerJwtGuard)
  async getOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentCustomer() customer: CustomerPayload,
  ): Promise<OrderDetail> {
    return this.ordersService.getOrder(id, customer.sub);
  }
}
