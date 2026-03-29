import { BadRequestException } from '@nestjs/common';

import type {
  BxgyRuleConfig,
  CartItemForDiscount,
  DiscountResult,
  DiscountRow,
} from '../discount.types';

/**
 * Evaluates one discount rule against the current cart.
 *
 * All monetary values are in the store's base currency (same unit as product prices).
 * Throws BadRequestException with a user-friendly message when the discount is
 * ineligible — the error propagates unchanged through the HTTP response layer.
 *
 * This function is intentionally stateless (pure) so it is easily unit-testable.
 */
export function evaluateDiscount(
  discount: DiscountRow,
  items: CartItemForDiscount[],
  subtotal: number,
  customerUsageCount: number,
): DiscountResult {
  // ── 1. Active flag ────────────────────────────────────────────────────────
  if (!discount.is_active) {
    throw new BadRequestException('This discount is no longer active.');
  }

  // ── 2. Date window ────────────────────────────────────────────────────────
  const now = new Date();
  if (discount.starts_at && now < discount.starts_at) {
    throw new BadRequestException('This discount has not started yet.');
  }
  if (discount.ends_at && now > discount.ends_at) {
    throw new BadRequestException('This discount has expired.');
  }

  // ── 3. Global usage cap ───────────────────────────────────────────────────
  if (discount.usage_limit !== null && discount.usage_count >= discount.usage_limit) {
    throw new BadRequestException('This discount has reached its usage limit.');
  }

  // ── 4. Per-customer cap ───────────────────────────────────────────────────
  if (discount.per_customer_limit !== null && customerUsageCount >= discount.per_customer_limit) {
    throw new BadRequestException(
      'You have already used this discount the maximum number of times.',
    );
  }

  // ── 5. Minimum order amount ───────────────────────────────────────────────
  if (discount.min_order_amount !== null && subtotal < discount.min_order_amount) {
    throw new BadRequestException(
      `A minimum order of ${discount.min_order_amount} is required for this discount.`,
    );
  }

  // ── 6. Dispatch to type-specific calculator ───────────────────────────────
  switch (discount.type) {
    case 'PERCENTAGE':
      return computePercentage(discount, items, subtotal);

    case 'FIXED_AMOUNT':
      return computeFixed(discount, items, subtotal);

    case 'FREE_SHIPPING':
      return {
        discountId: discount.id,
        discountAmount: 0,
        freeShipping: true,
        description: 'Free shipping applied',
      };

    case 'BXGY':
      return computeBxgy(discount, items);

    default:
      throw new BadRequestException('Unknown discount type.');
  }
}

// ── PERCENTAGE ────────────────────────────────────────────────────────────────

function computePercentage(
  discount: DiscountRow,
  items: CartItemForDiscount[],
  subtotal: number,
): DiscountResult {
  const base = resolveBase(discount, items, subtotal);
  let amount = round2((base * discount.value) / 100);
  if (discount.max_discount_amount !== null) {
    amount = Math.min(amount, discount.max_discount_amount);
  }
  return {
    discountId: discount.id,
    discountAmount: amount,
    freeShipping: false,
    description: `${discount.value}% off`,
  };
}

// ── FIXED AMOUNT ──────────────────────────────────────────────────────────────

function computeFixed(
  discount: DiscountRow,
  items: CartItemForDiscount[],
  subtotal: number,
): DiscountResult {
  const base = resolveBase(discount, items, subtotal);
  // Never discount more than the applicable base — prevents negative totals.
  const amount = Math.min(round2(discount.value), round2(base));
  return {
    discountId: discount.id,
    discountAmount: amount,
    freeShipping: false,
    description: `${discount.value} off`,
  };
}

// ── BXGY (Buy X Get Y Free) ───────────────────────────────────────────────────

function computeBxgy(discount: DiscountRow, items: CartItemForDiscount[]): DiscountResult {
  const cfg = discount.rule_config as BxgyRuleConfig;

  if (!cfg?.buy_quantity || !cfg?.get_quantity) {
    throw new BadRequestException('Invalid BXGY rule configuration.');
  }

  // Restrict to specific products when applies_to_ids is provided.
  const qualifyingItems =
    discount.applies_to_ids.length > 0
      ? items.filter((i) => discount.applies_to_ids.includes(i.productId))
      : items;

  const totalQty = qualifyingItems.reduce((sum, i) => sum + i.quantity, 0);
  const groupSize = cfg.buy_quantity + cfg.get_quantity;
  const freeGroups = Math.floor(totalQty / groupSize);

  if (freeGroups === 0) {
    throw new BadRequestException(`Add at least ${groupSize} qualifying items to use this offer.`);
  }

  // Free items are the cheapest units in the qualifying set
  // (most beneficial interpretation for the customer).
  const unitPrices: number[] = qualifyingItems.flatMap((i) =>
    Array<number>(i.quantity).fill(i.price),
  );
  unitPrices.sort((a, b) => a - b); // ascending — cheapest first

  const freeCount = freeGroups * cfg.get_quantity;
  const amount = round2(unitPrices.slice(0, freeCount).reduce((s, p) => s + p, 0));

  return {
    discountId: discount.id,
    discountAmount: amount,
    freeShipping: false,
    description: `Buy ${cfg.buy_quantity} get ${cfg.get_quantity} free`,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Resolves the monetary base the discount percentage/amount is applied to.
 *
 * ORDER      → full cart subtotal
 * PRODUCT    → sum of qualifying product line items
 * CATEGORY   → sum of qualifying category line items
 *              (items must have categoryId populated by the caller)
 */
function resolveBase(
  discount: DiscountRow,
  items: CartItemForDiscount[],
  subtotal: number,
): number {
  if (discount.applies_to === 'ORDER' || discount.applies_to_ids.length === 0) {
    return subtotal;
  }

  if (discount.applies_to === 'PRODUCT') {
    const base = items
      .filter((i) => discount.applies_to_ids.includes(i.productId))
      .reduce((sum, i) => sum + i.price * i.quantity, 0);
    // If no matching products, return 0 so the discount computes to $0.
    return base;
  }

  if (discount.applies_to === 'CATEGORY') {
    return items
      .filter((i) => i.categoryId != null && discount.applies_to_ids.includes(i.categoryId))
      .reduce((sum, i) => sum + i.price * i.quantity, 0);
  }

  return subtotal;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
