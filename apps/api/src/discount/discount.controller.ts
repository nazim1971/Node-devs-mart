import type { UserRole } from '@mart/types';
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
  Query,
  UseGuards,
} from '@nestjs/common';

import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { CustomerPayload } from '../customers/customer.types';
import { CurrentCustomer } from '../customers/decorators/current-customer.decorator';
import { CustomerOptionalJwtGuard } from '../customers/guards/customer-optional-jwt.guard';

import { DiscountService } from './discount.service';
import { CreateDiscountDto } from './dto/create-discount.dto';
import { QueryDiscountDto } from './dto/query-discount.dto';
import { UpdateDiscountDto } from './dto/update-discount.dto';
import { ValidateCouponDto } from './dto/validate-coupon.dto';

@Controller('discounts')
export class DiscountController {
  constructor(private readonly discountService: DiscountService) {}

  // ── Admin CRUD ────────────────────────────────────────────────────────────────

  /**
   * GET /discounts
   * List all discounts with pagination and optional filters.
   * Includes real-time usage_count for each coupon.
   */
  @Get()
  @Roles('MANAGER' as UserRole, 'OWNER' as UserRole)
  findAll(@Query() query: QueryDiscountDto) {
    return this.discountService.findAll(query);
  }

  /**
   * POST /discounts
   * Create a coupon or automatic discount rule.
   */
  @Post()
  @Roles('MANAGER' as UserRole, 'OWNER' as UserRole)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateDiscountDto) {
    return this.discountService.create(dto);
  }

  /**
   * GET /discounts/:id
   * Retrieve a single discount by ID.
   */
  @Get(':id')
  @Roles('MANAGER' as UserRole, 'OWNER' as UserRole)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.discountService.findOne(id);
  }

  /**
   * PUT /discounts/:id
   * Update any fields on a discount (partial update supported).
   * To disable a discount: PUT { isActive: false }
   * To schedule a flash sale: PUT { startsAt: '...', endsAt: '...' }
   */
  @Put(':id')
  @Roles('MANAGER' as UserRole, 'OWNER' as UserRole)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDiscountDto) {
    return this.discountService.update(id, dto);
  }

  /**
   * DELETE /discounts/:id
   * Permanently removes a discount. OWNER role required.
   * For a soft disable, use PUT { isActive: false } instead.
   */
  @Delete(':id')
  @Roles('OWNER' as UserRole)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.discountService.remove(id);
  }

  // ── Storefront ────────────────────────────────────────────────────────────────

  /**
   * POST /discounts/validate
   * Validates a coupon code against the customer's current cart and returns
   * the calculated discount amount WITHOUT committing any state.
   *
   * This is a "preview" endpoint called from the storefront checkout flow
   * so the customer can see their savings before placing the order.
   *
   * Auth: optional — works for both guests (x-cart-id header) and logged-in customers.
   */
  @Post('validate')
  @Public()
  @UseGuards(CustomerOptionalJwtGuard)
  @HttpCode(HttpStatus.OK)
  validateCoupon(
    @Body() dto: ValidateCouponDto,
    @CurrentCustomer() customer: CustomerPayload | null,
    @Headers('x-cart-id') cartIdHeader: string | undefined,
  ) {
    const cartId = cartIdHeader ?? dto.cartId ?? null;
    return this.discountService.validateCoupon(dto.couponCode, cartId, customer);
  }
}
