import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CartService } from '../cart/cart.service';
import type { CartContext } from '../cart/cart.types';
import type { CustomerPayload } from '../customers/customer.types';
import { PrismaService } from '../prisma/prisma.service';
import { requireTenantStore } from '../tenant/tenant.context';

import type {
  CartItemForDiscount,
  DiscountRow,
  DiscountSummary,
  ValidateCouponResult,
} from './discount.types';
import type { CreateDiscountDto } from './dto/create-discount.dto';
import type { QueryDiscountDto } from './dto/query-discount.dto';
import type { UpdateDiscountDto } from './dto/update-discount.dto';
import { evaluateDiscount } from './engines/discount-rule.engine';

@Injectable()
export class DiscountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
  ) {}

  // ── Admin CRUD ───────────────────────────────────────────────────────────────

  async create(dto: CreateDiscountDto): Promise<DiscountSummary> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    // Enforce unique code constraint (code IS NULL = automatic, no uniqueness needed)
    if (dto.code) {
      const existing = await db.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM "${schemaName}".discounts WHERE code = $1 LIMIT 1`,
        dto.code,
      );
      if (existing.length > 0) {
        throw new ConflictException(`Coupon code "${dto.code}" already exists.`);
      }
    }

    const rows = await db.$queryRawUnsafe<DiscountRow[]>(
      `INSERT INTO "${schemaName}".discounts
         (code, type, value, min_order_amount, max_discount_amount,
          usage_limit, per_customer_limit, is_active,
          starts_at, ends_at, applies_to, applies_to_ids, rule_config)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::uuid[], $13::jsonb)
       RETURNING *`,
      dto.code ?? null,
      dto.type,
      dto.value,
      dto.minOrderAmount ?? null,
      dto.maxDiscountAmount ?? null,
      dto.usageLimit ?? null,
      dto.perCustomerLimit ?? null,
      dto.isActive,
      dto.startsAt ?? null,
      dto.endsAt ?? null,
      dto.appliesTo,
      dto.appliesToIds,
      JSON.stringify(dto.ruleConfig),
    );

    return toSummary(rows[0]!);
  }

  async findAll(
    query: QueryDiscountDto,
  ): Promise<{ data: DiscountSummary[]; total: number; page: number; limit: number }> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIdx = 1;

    if (query.type) {
      conditions.push(`type = $${paramIdx++}`);
      params.push(query.type);
    }

    if (query.hasCode === true) {
      conditions.push(`code IS NOT NULL`);
    } else if (query.hasCode === false) {
      conditions.push(`code IS NULL`);
    }

    if (query.activeOnly) {
      const now = new Date().toISOString();
      conditions.push(
        `is_active = TRUE AND (starts_at IS NULL OR starts_at <= $${paramIdx}::timestamptz) AND (ends_at IS NULL OR ends_at >= $${paramIdx + 1}::timestamptz)`,
      );
      params.push(now, now);
      paramIdx += 2;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRows = await db.$queryRawUnsafe<Array<{ count: string }>>(
      `SELECT COUNT(*)::text AS count FROM "${schemaName}".discounts ${where}`,
      ...params,
    );
    const total = parseInt(countRows[0]?.count ?? '0', 10);

    const rows = await db.$queryRawUnsafe<DiscountRow[]>(
      `SELECT * FROM "${schemaName}".discounts ${where}
       ORDER BY created_at DESC
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      ...params,
      limit,
      offset,
    );

    return { data: rows.map(toSummary), total, page, limit };
  }

  async findOne(id: string): Promise<DiscountSummary> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    const rows = await db.$queryRawUnsafe<DiscountRow[]>(
      `SELECT * FROM "${schemaName}".discounts WHERE id = $1::uuid LIMIT 1`,
      id,
    );
    if (!rows.length) throw new NotFoundException('Discount not found.');
    return toSummary(rows[0]!);
  }

  async update(id: string, dto: UpdateDiscountDto): Promise<DiscountSummary> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    // Ensure it exists
    await this.findOne(id);

    // Code uniqueness check (only when changing the code)
    const partialDto = dto as Partial<CreateDiscountDto>;
    if ('code' in dto && partialDto.code !== undefined) {
      const dtoCode = partialDto.code;
      if (dtoCode) {
        const conflict = await db.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT id FROM "${schemaName}".discounts WHERE code = $1 AND id <> $2::uuid LIMIT 1`,
          dtoCode,
          id,
        );
        if (conflict.length > 0) {
          throw new ConflictException(`Coupon code "${dtoCode}" is already in use.`);
        }
      }
    }

    // Build dynamic SET clause from provided fields only.
    const setClauses: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    let p = 1;

    const fieldMap: Record<string, string> = {
      code: 'code',
      type: 'type',
      value: 'value',
      minOrderAmount: 'min_order_amount',
      maxDiscountAmount: 'max_discount_amount',
      usageLimit: 'usage_limit',
      perCustomerLimit: 'per_customer_limit',
      isActive: 'is_active',
      startsAt: 'starts_at',
      endsAt: 'ends_at',
      appliesTo: 'applies_to',
      appliesToIds: 'applies_to_ids',
      ruleConfig: 'rule_config',
    };

    for (const [dtoKey, dbCol] of Object.entries(fieldMap)) {
      if (Object.prototype.hasOwnProperty.call(dto, dtoKey)) {
        const val = (dto as Record<string, unknown>)[dtoKey];
        if (dtoKey === 'appliesToIds') {
          setClauses.push(`${dbCol} = $${p++}::uuid[]`);
          params.push(val);
        } else if (dtoKey === 'ruleConfig') {
          setClauses.push(`${dbCol} = $${p++}::jsonb`);
          params.push(JSON.stringify(val));
        } else {
          setClauses.push(`${dbCol} = $${p++}`);
          params.push(val ?? null);
        }
      }
    }

    params.push(id);
    const rows = await db.$queryRawUnsafe<DiscountRow[]>(
      `UPDATE "${schemaName}".discounts
       SET ${setClauses.join(', ')}
       WHERE id = $${p}::uuid
       RETURNING *`,
      ...params,
    );

    return toSummary(rows[0]!);
  }

  async remove(id: string): Promise<void> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    const result = await db.$executeRawUnsafe(
      `DELETE FROM "${schemaName}".discounts WHERE id = $1::uuid`,
      id,
    );
    if (result === 0) throw new NotFoundException('Discount not found.');
  }

  // ── Storefront coupon validation ─────────────────────────────────────────────

  /**
   * Validates a coupon code against the customer's active cart.
   * Used as a preview step before checkout — does NOT commit any state.
   */
  async validateCoupon(
    couponCode: string,
    rawCartId: string | null,
    customer: CustomerPayload | null,
  ): Promise<ValidateCouponResult> {
    const { tenant, schemaName } = requireTenantStore();

    const ctx = this.buildCartContext(customer, rawCartId, tenant.id, schemaName);
    const items = await this.cartService.getCartItems(ctx);

    if (items.length === 0) {
      throw new BadRequestException('Your cart is empty.');
    }

    const discount = await this.resolveCouponByCode(couponCode, schemaName);
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const discountItems: CartItemForDiscount[] = items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      price: i.price,
      quantity: i.quantity,
    }));

    const usageCount = customer
      ? await this.getCustomerUsageCount(discount.id, customer.sub, schemaName)
      : 0;

    const result = evaluateDiscount(discount, discountItems, subtotal, usageCount);

    return {
      valid: true,
      discountAmount: result.discountAmount,
      freeShipping: result.freeShipping,
      description: result.description,
    };
  }

  // ── Helpers used by OrdersService ────────────────────────────────────────────

  /**
   * Looks up a discount by code and validates that it is structurally valid.
   * Does NOT check usage counts or dates — the full check happens in evaluateDiscount().
   */
  async resolveCouponByCode(code: string, schemaName: string): Promise<DiscountRow> {
    const db = this.prisma.forTenant();
    const rows = await db.$queryRawUnsafe<DiscountRow[]>(
      `SELECT * FROM "${schemaName}".discounts WHERE UPPER(code) = UPPER($1) LIMIT 1`,
      code,
    );
    if (!rows.length) {
      throw new BadRequestException(`Coupon code "${code}" is not valid.`);
    }
    return rows[0]!;
  }

  /**
   * Returns all active automatic discounts (code IS NULL) that are currently
   * within their date window. Ordered by value descending so callers can easily
   * pick the highest-value one.
   */
  async findActiveAutomatic(schemaName: string): Promise<DiscountRow[]> {
    const db = this.prisma.forTenant();
    const now = new Date().toISOString();
    return db.$queryRawUnsafe<DiscountRow[]>(
      `SELECT * FROM "${schemaName}".discounts
       WHERE code IS NULL
         AND is_active = TRUE
         AND (starts_at IS NULL OR starts_at <= $1::timestamptz)
         AND (ends_at   IS NULL OR ends_at   >= $2::timestamptz)
       ORDER BY value DESC`,
      now,
      now,
    );
  }

  /** How many times has this customer already used a given discount? */
  async getCustomerUsageCount(
    discountId: string,
    customerId: string,
    schemaName: string,
  ): Promise<number> {
    const db = this.prisma.forTenant();
    const rows = await db.$queryRawUnsafe<Array<{ count: string }>>(
      `SELECT COUNT(*)::text AS count
       FROM "${schemaName}".discount_usages
       WHERE discount_id = $1::uuid AND customer_id = $2::uuid`,
      discountId,
      customerId,
    );
    return parseInt(rows[0]?.count ?? '0', 10);
  }

  /**
   * Atomically increments usage_count and inserts a discount_usages row.
   * The UPDATE uses a conditional increment to prevent overshooting the cap under
   * concurrent load without a table-level lock.
   */
  async recordUsage(
    discountId: string,
    orderId: string,
    customerId: string,
    amount: number,
    schemaName: string,
  ): Promise<void> {
    const db = this.prisma.forTenant();

    await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".discounts
       SET usage_count = usage_count + 1, updated_at = NOW()
       WHERE id = $1::uuid
         AND (usage_limit IS NULL OR usage_count < usage_limit)`,
      discountId,
    );

    await db.$executeRawUnsafe(
      `INSERT INTO "${schemaName}".discount_usages
         (discount_id, order_id, customer_id, amount)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4)`,
      discountId,
      orderId,
      customerId,
      amount,
    );
  }

  // ── Private helpers ───────────────────────────────────────────────────────────

  private buildCartContext(
    customer: CustomerPayload | null,
    rawCartId: string | null,
    tenantId: string,
    schemaName: string,
  ): CartContext {
    if (customer) {
      return { type: 'customer', customerId: customer.sub, tenantId, schemaName };
    }
    if (!rawCartId) {
      throw new BadRequestException('x-cart-id header is required for guest coupon validation.');
    }
    return { type: 'guest', cartId: rawCartId, tenantId, schemaName };
  }
}

// ── Row → summary transformer ─────────────────────────────────────────────────

function toSummary(row: DiscountRow): DiscountSummary {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: Number(row.value),
    minOrderAmount: row.min_order_amount !== null ? Number(row.min_order_amount) : null,
    maxDiscountAmount: row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
    usageLimit: row.usage_limit,
    usageCount: row.usage_count,
    perCustomerLimit: row.per_customer_limit,
    isActive: row.is_active,
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : null,
    endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
    appliesTo: row.applies_to,
    appliesToIds: row.applies_to_ids ?? [],
    ruleConfig: row.rule_config as Record<string, unknown>,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
