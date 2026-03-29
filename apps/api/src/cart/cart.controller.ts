import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import type { CustomerPayload } from '../customers/customer.types';
import { CurrentCustomer } from '../customers/decorators/current-customer.decorator';
import { CustomerJwtGuard } from '../customers/guards/customer-jwt.guard';
import { CustomerOptionalJwtGuard } from '../customers/guards/customer-optional-jwt.guard';

import { CartService } from './cart.service';
import type { Cart } from './cart.types';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

/**
 * CartController — serves both guest and authenticated customers.
 *
 * Auth rules:
 *  - All endpoints are @Public() (bypass global staff JwtAuthGuard)
 *  - CustomerOptionalJwtGuard sets request.customer to CustomerPayload | null
 *  - Guest carts are identified by the x-cart-id header (UUID stored in browser localStorage)
 *  - Customer carts are identified by the JWT sub (customerId)
 */
@Public()
@UseGuards(CustomerOptionalJwtGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  /** GET /cart — retrieve current cart */
  @Get()
  async getCart(
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartId: string,
  ): Promise<Cart> {
    const ctx = this.cartService.buildContext(customer?.sub ?? null, cartId ?? null);
    return this.cartService.getCart(ctx);
  }

  /** POST /cart/items — add a product to the cart */
  @Post('items')
  async addItem(
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartId: string,
    @Body() dto: AddToCartDto,
  ): Promise<Cart> {
    const ctx = this.cartService.buildContext(customer?.sub ?? null, cartId ?? null);
    return this.cartService.addItem(ctx, dto);
  }

  /** PUT /cart/items/:itemId — update quantity */
  @Put('items/:itemId')
  async updateItem(
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateCartItemDto,
  ): Promise<Cart> {
    const ctx = this.cartService.buildContext(customer?.sub ?? null, cartId ?? null);
    return this.cartService.updateItem(ctx, itemId, dto);
  }

  /** DELETE /cart/items/:itemId — remove item */
  @Delete('items/:itemId')
  async removeItem(
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<Cart> {
    const ctx = this.cartService.buildContext(customer?.sub ?? null, cartId ?? null);
    return this.cartService.removeItem(ctx, itemId);
  }

  /** DELETE /cart — clear all items */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearCart(
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartId: string,
  ): Promise<void> {
    const ctx = this.cartService.buildContext(customer?.sub ?? null, cartId ?? null);
    return this.cartService.clearCart(ctx);
  }

  /**
   * POST /cart/merge — merge guest cart into customer cart.
   * Called after login: provide both Authorization header (customer JWT)
   * and x-cart-id header (guest cart UUID).
   */
  @Post('merge')
  @UseGuards(CustomerJwtGuard) // Override optional → require auth for merge
  async mergeCart(
    @CurrentCustomer() customer: CustomerPayload,
    @Headers('x-cart-id') guestCartId: string,
  ): Promise<Cart> {
    const { requireTenantStore } = await import('../tenant/tenant.context');
    const { tenant, schemaName } = requireTenantStore();
    return this.cartService.mergeGuestCart(customer.sub, guestCartId, tenant.id, schemaName);
  }
}
