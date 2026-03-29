/**
 * Cart domain types shared between CartService and CartController.
 */

/** A single line item stored in the cart (Redis or DB) */
export interface CartItem {
  /** UUID — generated on add; stored in Redis payload or cart_items.id */
  id: string;
  productId: string;
  variantId: string | null;
  title: string;
  sku: string | null;
  /** Price snapshot at time of "add to cart" */
  price: number;
  thumbnail: string | null;
  quantity: number;
  /** e.g. { size: "M", color: "Red" } */
  options: Record<string, string>;
}

/** Aggregate cart returned to the client */
export interface Cart {
  items: CartItem[];
  subtotal: number;
  totalItems: number;
}

/**
 * Resolved cart context — tells CartService which storage backend to use.
 * The tenantId and schemaName always mirror the active TenantStore.
 */
export type CartContext =
  | { type: 'customer'; customerId: string; tenantId: string; schemaName: string }
  | { type: 'guest'; cartId: string; tenantId: string; schemaName: string };
