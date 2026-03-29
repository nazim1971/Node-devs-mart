import { randomUUID } from 'crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { CartService } from '../cart/cart.service';
import type { CartContext, CartItem } from '../cart/cart.types';
import type { CustomerPayload } from '../customers/customer.types';
import { CustomersService } from '../customers/customers.service';
import { DiscountService } from '../discount/discount.service';
import type { CartItemForDiscount, DiscountResult } from '../discount/discount.types';
import { evaluateDiscount } from '../discount/engines/discount-rule.engine';
import { PrismaService } from '../prisma/prisma.service';
import { requireTenantStore } from '../tenant/tenant.context';

import type { CheckoutDto } from './dto/checkout.dto';

// ── Shipping method rates (placeholder — real shipping engine in Step 12) ─────
const SHIPPING_RATES: Record<string, number> = {
  standard: 5.0,
  express: 15.0,
};

// ── DB row shapes ─────────────────────────────────────────────────────────────

export interface OrderSummary {
  id: string;
  orderNumber: number;
  status: string;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  total: number;
  currency: string;
  shippingAddress: Record<string, unknown>;
  notes: string | null;
  createdAt: Date;
}

export interface OrderDetail extends OrderSummary {
  items: Array<{
    id: string;
    productId: string;
    variantId: string | null;
    title: string;
    sku: string | null;
    quantity: number;
    unitPrice: number;
    total: number;
    options: Record<string, string>;
  }>;
}

interface ProductStockRow {
  id: string;
  stock: number;
  is_active: boolean;
}

interface VariantStockRow {
  id: string;
  stock: number;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
    private readonly customersService: CustomersService,
    private readonly discountService: DiscountService,
  ) {}

  // ── Checkout ─────────────────────────────────────────────────────────────────

  async checkout(
    dto: CheckoutDto,
    customer: CustomerPayload | null,
    guestCartId: string | null,
  ): Promise<OrderSummary> {
    const { tenant, schemaName } = requireTenantStore();

    // ── Resolve cart context ────────────────────────────────────────────────────
    let ctx: CartContext;
    if (customer) {
      ctx = {
        type: 'customer',
        customerId: customer.sub,
        tenantId: tenant.id,
        schemaName,
      };
    } else {
      // Guest checkout — require email + guestCartId
      if (!dto.guestEmail || !dto.guestFirstName || !dto.guestLastName) {
        throw new BadRequestException(
          'guestEmail, guestFirstName, and guestLastName are required for guest checkout',
        );
      }
      const cartId = guestCartId ?? dto.guestCartId;
      if (!cartId) {
        throw new BadRequestException(
          'x-cart-id header or guestCartId body field is required for guest checkout',
        );
      }
      ctx = { type: 'guest', cartId, tenantId: tenant.id, schemaName };
    }

    // ── Load cart items ─────────────────────────────────────────────────────────
    const items = await this.cartService.getCartItems(ctx);
    if (items.length === 0) {
      throw new UnprocessableEntityException('Cart is empty');
    }

    // ── Validate stock ──────────────────────────────────────────────────────────
    await this.validateStock(items, schemaName);

    // ── Resolve/create customer ID ──────────────────────────────────────────────
    let customerId: string;
    if (customer) {
      customerId = customer.sub;
    } else {
      customerId = await this.customersService.findOrCreateGuest(
        dto.guestEmail!,
        dto.guestFirstName!,
        dto.guestLastName!,
        schemaName,
      );
    }

    // ── Get currency from store settings ────────────────────────────────────────
    const db = this.prisma.forTenant();
    const storeRows = await db.$queryRawUnsafe<Array<{ currency: string }>>(
      `SELECT currency FROM "${schemaName}".store_settings LIMIT 1`,
    );
    const currency = storeRows[0]?.currency ?? 'USD';

    // ── Pricing ─────────────────────────────────────────────────────────────────
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    let shippingCost = SHIPPING_RATES[dto.shippingMethod] ?? SHIPPING_RATES['standard']!;
    const taxAmount = 0; // Tax engine added later

    // ── Discount engine ──────────────────────────────────────────────────────────
    const discountItems: CartItemForDiscount[] = items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      price: i.price,
      quantity: i.quantity,
    }));

    let appliedDiscount: DiscountResult | null = null;
    let appliedCouponCode: string | null = dto.couponCode ?? null;

    // Apply manual coupon code first
    if (dto.couponCode) {
      const discount = await this.discountService.resolveCouponByCode(dto.couponCode, schemaName);
      const usageCount = customer
        ? await this.discountService.getCustomerUsageCount(discount.id, customer.sub, schemaName)
        : 0;
      appliedDiscount = evaluateDiscount(discount, discountItems, subtotal, usageCount);
    }

    // If no manual coupon, find the best applicable automatic discount
    if (!appliedDiscount) {
      const autoDiscounts = await this.discountService.findActiveAutomatic(schemaName);
      for (const auto of autoDiscounts) {
        try {
          const usageCount = customer
            ? await this.discountService.getCustomerUsageCount(auto.id, customer.sub, schemaName)
            : 0;
          const result = evaluateDiscount(auto, discountItems, subtotal, usageCount);
          // Use the first eligible one (already ordered by value DESC)
          appliedDiscount = result;
          appliedCouponCode = auto.code; // null for automatic discounts
          break;
        } catch {
          // Not eligible — try next
        }
      }
    }

    const discountAmount = round2(appliedDiscount?.discountAmount ?? 0);
    if (appliedDiscount?.freeShipping) {
      shippingCost = 0;
    }

    const total = subtotal + shippingCost + taxAmount - discountAmount;

    // ── Create order + items in a transaction ────────────────────────────────────
    const orderId = randomUUID();
    const shippingAddress = {
      firstName: dto.shipping.firstName,
      lastName: dto.shipping.lastName,
      addressLine1: dto.shipping.addressLine1,
      addressLine2: dto.shipping.addressLine2 ?? null,
      city: dto.shipping.city,
      state: dto.shipping.state,
      postalCode: dto.shipping.postalCode,
      country: dto.shipping.country,
      phone: dto.shipping.phone ?? null,
    };

    // Insert order
    const orderRows = await db.$queryRawUnsafe<OrderSummary[]>(
      `INSERT INTO "${schemaName}".orders
         (id, customer_id, status, subtotal, discount_amount, shipping_cost,
          tax_amount, total, currency, shipping_address, notes, coupon_code)
       VALUES
         ($1::uuid, $2::uuid, 'PENDING', $3, $4, $5, $6, $7, $8,
          $9::jsonb, $10, $11)
       RETURNING
         id,
         order_number      AS "orderNumber",
         status,
         subtotal::float   AS "subtotal",
         discount_amount::float AS "discountAmount",
         shipping_cost::float   AS "shippingCost",
         tax_amount::float      AS "taxAmount",
         total::float           AS "total",
         currency,
         shipping_address       AS "shippingAddress",
         notes,
         created_at             AS "createdAt"`,
      orderId,
      customerId,
      round2(subtotal),
      round2(discountAmount),
      round2(shippingCost),
      round2(taxAmount),
      round2(total),
      currency,
      JSON.stringify(shippingAddress),
      dto.notes ?? null,
      appliedCouponCode,
    );

    const order = orderRows[0]!;

    // Insert order items and decrement stock in a single loop
    for (const item of items) {
      const itemTotal = round2(item.price * item.quantity);

      await db.$executeRawUnsafe(
        `INSERT INTO "${schemaName}".order_items
           (id, order_id, product_id, variant_id, title, sku, quantity, unit_price, total, options)
         VALUES
           ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
        randomUUID(),
        orderId,
        item.productId,
        item.variantId ?? null,
        item.title,
        item.sku ?? null,
        item.quantity,
        round2(item.price),
        itemTotal,
        JSON.stringify(item.options),
      );

      // Decrement product stock (or variant stock if applicable)
      if (item.variantId) {
        await db.$executeRawUnsafe(
          `UPDATE "${schemaName}".product_variants
           SET stock = GREATEST(stock - $1, 0)
           WHERE id = $2::uuid`,
          item.quantity,
          item.variantId,
        );
      } else {
        await db.$executeRawUnsafe(
          `UPDATE "${schemaName}".products
           SET stock = GREATEST(stock - $1, 0)
           WHERE id = $2::uuid`,
          item.quantity,
          item.productId,
        );
      }
    }

    // ── Clear cart after successful order ────────────────────────────────────────
    await this.cartService.clearCart(ctx);
    // ── Record discount usage (increment counter + audit row) ──────────────────
    if (appliedDiscount) {
      await this.discountService.recordUsage(
        appliedDiscount.discountId,
        order.id,
        customerId,
        discountAmount,
        schemaName,
      );
    }
    return order;
  }

  // ── Order history ─────────────────────────────────────────────────────────────

  async getOrders(customerId: string): Promise<OrderSummary[]> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    return db.$queryRawUnsafe<OrderSummary[]>(
      `SELECT
         id,
         order_number          AS "orderNumber",
         status,
         subtotal::float       AS "subtotal",
         discount_amount::float AS "discountAmount",
         shipping_cost::float   AS "shippingCost",
         tax_amount::float      AS "taxAmount",
         total::float           AS "total",
         currency,
         shipping_address       AS "shippingAddress",
         notes,
         created_at             AS "createdAt"
       FROM "${schemaName}".orders
       WHERE customer_id = $1::uuid
       ORDER BY created_at DESC`,
      customerId,
    );
  }

  // ── Order detail ──────────────────────────────────────────────────────────────

  async getOrder(orderId: string, customerId: string): Promise<OrderDetail> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    const orders = await db.$queryRawUnsafe<OrderSummary[]>(
      `SELECT
         id,
         order_number          AS "orderNumber",
         status,
         subtotal::float       AS "subtotal",
         discount_amount::float AS "discountAmount",
         shipping_cost::float   AS "shippingCost",
         tax_amount::float      AS "taxAmount",
         total::float           AS "total",
         currency,
         shipping_address       AS "shippingAddress",
         notes,
         created_at             AS "createdAt"
       FROM "${schemaName}".orders
       WHERE id = $1::uuid AND customer_id = $2::uuid
       LIMIT 1`,
      orderId,
      customerId,
    );

    if (orders.length === 0) {
      throw new NotFoundException('Order not found');
    }
    const order = orders[0]!;

    const items = await db.$queryRawUnsafe<OrderDetail['items']>(
      `SELECT
         id,
         product_id  AS "productId",
         variant_id  AS "variantId",
         title,
         sku,
         quantity,
         unit_price::float AS "unitPrice",
         total::float      AS "total",
         options
       FROM "${schemaName}".order_items
       WHERE order_id = $1::uuid
       ORDER BY created_at ASC`,
      orderId,
    );

    return { ...order, items };
  }

  // ── Stock validation ──────────────────────────────────────────────────────────

  private async validateStock(items: CartItem[], schemaName: string): Promise<void> {
    const db = this.prisma.forTenant();

    for (const item of items) {
      if (item.variantId) {
        const rows = await db.$queryRawUnsafe<VariantStockRow[]>(
          `SELECT id, stock FROM "${schemaName}".product_variants
           WHERE id = $1::uuid LIMIT 1`,
          item.variantId,
        );
        if (!rows.length || rows[0]!.stock < item.quantity) {
          throw new UnprocessableEntityException(
            `Insufficient stock for "${item.title}" (variant). Available: ${rows[0]?.stock ?? 0}`,
          );
        }
      } else {
        const rows = await db.$queryRawUnsafe<ProductStockRow[]>(
          `SELECT id, stock, is_active FROM "${schemaName}".products
           WHERE id = $1::uuid LIMIT 1`,
          item.productId,
        );
        if (!rows.length || !rows[0]!.is_active) {
          throw new UnprocessableEntityException(`"${item.title}" is no longer available`);
        }
        if (rows[0]!.stock < item.quantity) {
          throw new UnprocessableEntityException(
            `Insufficient stock for "${item.title}". Available: ${rows[0]!.stock}`,
          );
        }
      }
    }
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
