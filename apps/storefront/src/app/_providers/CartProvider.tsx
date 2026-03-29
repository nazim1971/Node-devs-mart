'use client';

/**
 * CartProvider — manages cart state for the storefront.
 *
 * Architecture:
 *  - Guest cart:    identified by a UUID stored in localStorage (cartId).
 *                  The cartId is sent to the API as the x-cart-id header.
 *                  The API stores cart items in Redis.
 *  - Customer cart: identified by the customer JWT (sub = customerId).
 *                  Authorization: Bearer <token>
 *                  The API stores cart items in PostgreSQL.
 *
 * Cart merge:
 *  After login, call mergeGuestCart(). This calls POST /cart/merge with both
 *  the Authorization header and x-cart-id header, moving Redis items to DB.
 *
 * Data flow:
 *  mount → loadCart() → setItems()
 *  addItem/updateItem/removeItem → optimistic update → API call → re-sync
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CartLineItem {
  id: string;
  productId: string;
  variantId: string | null;
  title: string;
  sku: string | null;
  price: number;
  thumbnail: string | null;
  quantity: number;
  options: Record<string, string>;
}

export interface CartState {
  items: CartLineItem[];
  subtotal: number;
  totalItems: number;
}

interface CartContextValue extends CartState {
  isLoading: boolean;
  customerToken: string | null;
  cartId: string;
  /** Tenant ID (passed from server layout via Providers) */
  tenantId: string;
  /** API base URL (passed from server layout via Providers) */
  apiUrl: string;
  /** Add a product to the cart */
  addItem: (payload: {
    productId: string;
    variantId?: string;
    quantity: number;
  }) => Promise<void>;
  /** Update the quantity of an existing item */
  updateItem: (itemId: string, quantity: number) => Promise<void>;
  /** Remove an item from the cart */
  removeItem: (itemId: string) => Promise<void>;
  /** Clear all items */
  clearCart: () => Promise<void>;
  /** Set customer JWT after login */
  setCustomerToken: (token: string | null) => void;
  /** Merge guest cart into customer cart after login */
  mergeGuestCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

// ── Constants ─────────────────────────────────────────────────────────────────

const CART_ID_KEY = '__mrt_cart_id__';
const CUSTOMER_TOKEN_KEY = '__mrt_cust_token__';

function getOrCreateCartId(): string {
  try {
    const existing = localStorage.getItem(CART_ID_KEY);
    if (existing) return existing;
    // Generate a new UUID for the guest cart
    const id = crypto.randomUUID();
    localStorage.setItem(CART_ID_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function getStoredCustomerToken(): string | null {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

// ── Provider ──────────────────────────────────────────────────────────────────

interface Props {
  children: ReactNode;
  tenantId: string;
  apiUrl: string;
}

export function CartProvider({ children, tenantId, apiUrl }: Props): JSX.Element {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [customerToken, setCustomerTokenState] = useState<string | null>(null);
  const cartIdRef = useRef<string>('');

  // Initialise on mount (client-only)
  useEffect(() => {
    cartIdRef.current = getOrCreateCartId();
    const token = getStoredCustomerToken();
    setCustomerTokenState(token);
  }, []);

  // Load cart whenever customerToken changes (login/logout)
  useEffect(() => {
    if (!tenantId) return;
    void loadCart();
  }, [customerToken, tenantId]);

  // ── Helpers ────────────────────────────────────────────────────────────────

  function buildHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-tenant-id': tenantId,
    };
    if (customerToken) {
      headers['Authorization'] = `Bearer ${customerToken}`;
    } else {
      headers['x-cart-id'] = cartIdRef.current;
    }
    return headers;
  }

  async function callApi<T>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
  ): Promise<T> {
    const base = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/v1${path}`, {
      method,
      headers: buildHeaders(),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      throw new Error(err.message ?? `API error ${res.status}`);
    }
    return res.json() as Promise<T>;
  }

  // ── Cart load ──────────────────────────────────────────────────────────────

  async function loadCart(): Promise<void> {
    setIsLoading(true);
    try {
      const cart = await callApi<CartState>('/cart', 'GET');
      setItems(cart.items);
    } catch {
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }

  // ── Cart actions ───────────────────────────────────────────────────────────

  const addItem = useCallback(
    async (payload: { productId: string; variantId?: string; quantity: number }) => {
      const cart = await callApi<CartState>('/cart/items', 'POST', payload);
      setItems(cart.items);
    },
    [customerToken, tenantId],
  );

  const updateItem = useCallback(
    async (itemId: string, quantity: number) => {
      const cart = await callApi<CartState>(`/cart/items/${itemId}`, 'PUT', { quantity });
      setItems(cart.items);
    },
    [customerToken, tenantId],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      const cart = await callApi<CartState>(`/cart/items/${itemId}`, 'DELETE');
      setItems(cart.items);
    },
    [customerToken, tenantId],
  );

  const clearCart = useCallback(async () => {
    await callApi('/cart', 'DELETE');
    setItems([]);
  }, [customerToken, tenantId]);

  const setCustomerToken = useCallback((token: string | null) => {
    try {
      if (token) {
        localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
      } else {
        localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      }
    } catch {
      /* localStorage may be unavailable in some browser contexts */
    }
    setCustomerTokenState(token);
  }, []);

  const mergeGuestCart = useCallback(async () => {
    if (!customerToken) return;
    const guestCartId = cartIdRef.current;
    const base = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/v1/cart/merge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenantId,
        Authorization: `Bearer ${customerToken}`,
        'x-cart-id': guestCartId,
      },
    });
    if (res.ok) {
      const cart = (await res.json()) as CartState;
      setItems(cart.items);
      // Generate a new guest cartId (old one is now merged+deleted)
      try {
        const newId = crypto.randomUUID();
        localStorage.setItem(CART_ID_KEY, newId);
        cartIdRef.current = newId;
      } catch {
        /* ignore */
      }
    }
  }, [customerToken, tenantId, apiUrl]);

  // ── Derived values ──────────────────────────────────────────────────────────

  const totalItems = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items],
  );
  const subtotal = useMemo(
    () => Math.round(items.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100,
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      subtotal,
      totalItems,
      isLoading,
      customerToken,
      cartId: cartIdRef.current,
      tenantId,
      apiUrl,
      addItem,
      updateItem,
      removeItem,
      clearCart,
      setCustomerToken,
      mergeGuestCart,
    }),
    [items, subtotal, totalItems, isLoading, customerToken, tenantId, apiUrl, addItem, updateItem, removeItem, clearCart, setCustomerToken, mergeGuestCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside <CartProvider>');
  }
  return ctx;
}
