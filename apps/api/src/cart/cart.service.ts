import { randomUUID } from 'crypto';

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { requireTenantStore } from '../tenant/tenant.context';

import type { Cart, CartContext, CartItem } from './cart.types';
import type { AddToCartDto } from './dto/add-to-cart.dto';
import type { UpdateCartItemDto } from './dto/update-cart-item.dto';

// Redis TTL for guest carts — 7 days
const GUEST_CART_TTL_SECONDS = 7 * 24 * 3600;

/** DB row from product_variants query */
interface VariantRow {
  id: string;
  title: string;
  sku: string | null;
  price: string | null;
  stock: number;
  options: Record<string, string>;
}

/** DB row from products query */
interface ProductRow {
  id: string;
  title: string;
  slug: string;
  sku: string | null;
  price: string;
  stock: number;
  thumbnail: string | null;
}

/** Shape stored in Redis for a guest cart */
interface GuestCartPayload {
  items: CartItem[];
  updatedAt: string;
}

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  // ── Context builder ───────────────────────────────────────────────────────────

  buildContext(customerId: string | null, guestCartId: string | null): CartContext {
    const { tenant, schemaName } = requireTenantStore();
    if (customerId) {
      return { type: 'customer', customerId, tenantId: tenant.id, schemaName };
    }
    if (!guestCartId) {
      throw new BadRequestException('x-cart-id header is required for guest cart operations');
    }
    return { type: 'guest', cartId: guestCartId, tenantId: tenant.id, schemaName };
  }

  // ── Get cart ─────────────────────────────────────────────────────────────────

  async getCart(ctx: CartContext): Promise<Cart> {
    const items =
      ctx.type === 'customer'
        ? await this.getCustomerCartItems(ctx.customerId, ctx.schemaName)
        : await this.getGuestCartItems(ctx.cartId, ctx.tenantId);

    return this.buildCartResponse(items);
  }

  // ── Add item ─────────────────────────────────────────────────────────────────

  async addItem(ctx: CartContext, dto: AddToCartDto): Promise<Cart> {
    const { schemaName } = ctx;

    // Resolve product + optional variant
    const { product, variant } = await this.resolveProductAndVariant(
      dto.productId,
      dto.variantId ?? null,
      schemaName,
    );

    const effectivePrice = variant?.price ? parseFloat(variant.price) : parseFloat(product.price);

    const itemTemplate: Omit<CartItem, 'id' | 'quantity'> = {
      productId: product.id,
      variantId: variant?.id ?? null,
      title: product.title,
      sku: variant?.sku ?? product.sku,
      price: effectivePrice,
      thumbnail: product.thumbnail,
      options: variant?.options ?? {},
    };

    if (ctx.type === 'customer') {
      await this.addToCustomerCart(ctx.customerId, ctx.schemaName, dto, itemTemplate);
    } else {
      await this.addToGuestCart(ctx.cartId, ctx.tenantId, dto, itemTemplate);
    }

    return this.getCart(ctx);
  }

  // ── Update item quantity ──────────────────────────────────────────────────────

  async updateItem(ctx: CartContext, itemId: string, dto: UpdateCartItemDto): Promise<Cart> {
    if (ctx.type === 'customer') {
      await this.updateCustomerCartItem(ctx.customerId, ctx.schemaName, itemId, dto.quantity);
    } else {
      await this.updateGuestCartItem(ctx.cartId, ctx.tenantId, itemId, dto.quantity);
    }
    return this.getCart(ctx);
  }

  // ── Remove item ───────────────────────────────────────────────────────────────

  async removeItem(ctx: CartContext, itemId: string): Promise<Cart> {
    if (ctx.type === 'customer') {
      await this.removeCustomerCartItem(ctx.customerId, ctx.schemaName, itemId);
    } else {
      await this.removeGuestCartItem(ctx.cartId, ctx.tenantId, itemId);
    }
    return this.getCart(ctx);
  }

  // ── Clear cart ────────────────────────────────────────────────────────────────

  async clearCart(ctx: CartContext): Promise<void> {
    if (ctx.type === 'customer') {
      await this.prisma
        .forTenant()
        .$executeRawUnsafe(
          `DELETE FROM "${ctx.schemaName}".cart_items WHERE customer_id = $1::uuid`,
          ctx.customerId,
        );
    } else {
      await this.redis.del(this.guestCartKey(ctx.tenantId, ctx.cartId));
    }
  }

  // ── Merge guest cart into customer cart ───────────────────────────────────────

  /**
   * Called after a customer logs in.
   * Moves all items from the Redis guest cart into the customer's DB cart.
   * Items that already exist in the DB cart are incremented by the guest quantity.
   */
  async mergeGuestCart(
    customerId: string,
    guestCartId: string,
    tenantId: string,
    schemaName: string,
  ): Promise<Cart> {
    const guestItems = await this.getGuestCartItems(guestCartId, tenantId);

    const db = this.prisma.forTenant();

    for (const item of guestItems) {
      // Upsert: if (customer, product, variant) exists → add quantities
      await db.$executeRawUnsafe(
        `INSERT INTO "${schemaName}".cart_items
           (id, customer_id, product_id, variant_id, title, sku, price, thumbnail, quantity, options)
         VALUES
           ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10::jsonb)
         ON CONFLICT (customer_id, product_id, variant_id) DO UPDATE
           SET quantity = cart_items.quantity + EXCLUDED.quantity,
               updated_at = NOW()`,
        randomUUID(),
        customerId,
        item.productId,
        item.variantId ?? null,
        item.title,
        item.sku ?? null,
        item.price,
        item.thumbnail ?? null,
        item.quantity,
        JSON.stringify(item.options),
      );
    }

    // Delete the Redis guest cart
    await this.redis.del(this.guestCartKey(tenantId, guestCartId));

    const ctx: CartContext = { type: 'customer', customerId, tenantId, schemaName };
    return this.getCart(ctx);
  }

  // ── Public cart reader (used by OrdersService at checkout) ───────────────────

  async getCartItems(ctx: CartContext): Promise<CartItem[]> {
    return ctx.type === 'customer'
      ? this.getCustomerCartItems(ctx.customerId, ctx.schemaName)
      : this.getGuestCartItems(ctx.cartId, ctx.tenantId);
  }

  // ── Customer cart (DB) helpers ────────────────────────────────────────────────

  private async getCustomerCartItems(customerId: string, schemaName: string): Promise<CartItem[]> {
    const db = this.prisma.forTenant();
    const rows = await db.$queryRawUnsafe<
      Array<{
        id: string;
        product_id: string;
        variant_id: string | null;
        title: string;
        sku: string | null;
        price: string;
        thumbnail: string | null;
        quantity: number;
        options: Record<string, string>;
      }>
    >(
      `SELECT id, product_id, variant_id, title, sku, price::text, thumbnail, quantity, options
       FROM "${schemaName}".cart_items
       WHERE customer_id = $1::uuid
       ORDER BY added_at ASC`,
      customerId,
    );

    return rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      variantId: r.variant_id,
      title: r.title,
      sku: r.sku,
      price: parseFloat(r.price),
      thumbnail: r.thumbnail,
      quantity: r.quantity,
      options: (r.options as Record<string, string>) ?? {},
    }));
  }

  private async addToCustomerCart(
    customerId: string,
    schemaName: string,
    dto: AddToCartDto,
    item: Omit<CartItem, 'id' | 'quantity'>,
  ): Promise<void> {
    const db = this.prisma.forTenant();
    await db.$executeRawUnsafe(
      `INSERT INTO "${schemaName}".cart_items
         (id, customer_id, product_id, variant_id, title, sku, price, thumbnail, quantity, options)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (customer_id, product_id, variant_id) DO UPDATE
         SET quantity = cart_items.quantity + EXCLUDED.quantity,
             price    = EXCLUDED.price,
             updated_at = NOW()`,
      randomUUID(),
      customerId,
      dto.productId,
      dto.variantId ?? null,
      item.title,
      item.sku ?? null,
      item.price,
      item.thumbnail ?? null,
      dto.quantity,
      JSON.stringify(item.options),
    );
  }

  private async updateCustomerCartItem(
    customerId: string,
    schemaName: string,
    itemId: string,
    quantity: number,
  ): Promise<void> {
    const db = this.prisma.forTenant();
    const result = await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".cart_items
       SET quantity = $1, updated_at = NOW()
       WHERE id = $2::uuid AND customer_id = $3::uuid`,
      quantity,
      itemId,
      customerId,
    );
    if (result === 0) throw new NotFoundException('Cart item not found');
  }

  private async removeCustomerCartItem(
    customerId: string,
    schemaName: string,
    itemId: string,
  ): Promise<void> {
    await this.prisma
      .forTenant()
      .$executeRawUnsafe(
        `DELETE FROM "${schemaName}".cart_items WHERE id = $1::uuid AND customer_id = $2::uuid`,
        itemId,
        customerId,
      );
  }

  // ── Guest cart (Redis) helpers ────────────────────────────────────────────────

  private guestCartKey(tenantId: string, cartId: string): string {
    return `${tenantId}:cart:g:${cartId}`;
  }

  private async loadGuestCart(cartId: string, tenantId: string): Promise<GuestCartPayload> {
    const raw = await this.redis.get(this.guestCartKey(tenantId, cartId));
    if (!raw) return { items: [], updatedAt: new Date().toISOString() };
    return JSON.parse(raw) as GuestCartPayload;
  }

  private async saveGuestCart(
    cartId: string,
    tenantId: string,
    payload: GuestCartPayload,
  ): Promise<void> {
    payload.updatedAt = new Date().toISOString();
    await this.redis.setex(
      this.guestCartKey(tenantId, cartId),
      GUEST_CART_TTL_SECONDS,
      JSON.stringify(payload),
    );
  }

  private async getGuestCartItems(cartId: string, tenantId: string): Promise<CartItem[]> {
    const { items } = await this.loadGuestCart(cartId, tenantId);
    return items;
  }

  private async addToGuestCart(
    cartId: string,
    tenantId: string,
    dto: AddToCartDto,
    item: Omit<CartItem, 'id' | 'quantity'>,
  ): Promise<void> {
    const cart = await this.loadGuestCart(cartId, tenantId);

    const existingIndex = cart.items.findIndex(
      (i) => i.productId === dto.productId && i.variantId === (dto.variantId ?? null),
    );

    if (existingIndex >= 0) {
      cart.items[existingIndex]!.quantity += dto.quantity;
    } else {
      cart.items.push({ ...item, id: randomUUID(), quantity: dto.quantity });
    }

    await this.saveGuestCart(cartId, tenantId, cart);
  }

  private async updateGuestCartItem(
    cartId: string,
    tenantId: string,
    itemId: string,
    quantity: number,
  ): Promise<void> {
    const cart = await this.loadGuestCart(cartId, tenantId);
    const index = cart.items.findIndex((i) => i.id === itemId);
    if (index < 0) throw new NotFoundException('Cart item not found');
    cart.items[index]!.quantity = quantity;
    await this.saveGuestCart(cartId, tenantId, cart);
  }

  private async removeGuestCartItem(
    cartId: string,
    tenantId: string,
    itemId: string,
  ): Promise<void> {
    const cart = await this.loadGuestCart(cartId, tenantId);
    cart.items = cart.items.filter((i) => i.id !== itemId);
    await this.saveGuestCart(cartId, tenantId, cart);
  }

  // ── Product resolution ────────────────────────────────────────────────────────

  private async resolveProductAndVariant(
    productId: string,
    variantId: string | null,
    schemaName: string,
  ): Promise<{ product: ProductRow; variant: VariantRow | null }> {
    const db = this.prisma.forTenant();

    const products = await db.$queryRawUnsafe<ProductRow[]>(
      `SELECT
         p.id,
         p.title,
         p.slug,
         p.sku,
         p.price::text AS price,
         p.stock,
         (SELECT pi.url FROM "${schemaName}".product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.sort_order ASC LIMIT 1) AS thumbnail
       FROM "${schemaName}".products p
       WHERE p.id = $1::uuid AND p.is_active = true
       LIMIT 1`,
      productId,
    );

    if (products.length === 0) {
      throw new NotFoundException(`Product not found or unavailable`);
    }
    const product = products[0]!;

    let variant: VariantRow | null = null;
    if (variantId) {
      const variants = await db.$queryRawUnsafe<VariantRow[]>(
        `SELECT id, title, sku, price::text AS price, stock, options
         FROM "${schemaName}".product_variants
         WHERE id = $1::uuid AND product_id = $2::uuid
         LIMIT 1`,
        variantId,
        productId,
      );
      if (variants.length === 0) {
        throw new NotFoundException(`Product variant not found`);
      }
      variant = variants[0]!;
    }

    return { product, variant };
  }

  // ── Response builder ──────────────────────────────────────────────────────────

  private buildCartResponse(items: CartItem[]): Cart {
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
    return { items, subtotal: Math.round(subtotal * 100) / 100, totalItems };
  }
}
