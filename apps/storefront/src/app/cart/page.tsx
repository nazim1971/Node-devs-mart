'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type { CartLineItem } from '../_providers/CartProvider';
import { useCart } from '../_providers/CartProvider';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtPrice(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function CartRow({
  item,
  onUpdate,
  onRemove,
}: {
  item: CartLineItem;
  onUpdate: (id: string, qty: number) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}): JSX.Element {
  const [busy, setBusy] = useState(false);

  async function handleQty(delta: number): Promise<void> {
    const next = item.quantity + delta;
    if (next < 1) return;
    setBusy(true);
    try {
      await onUpdate(item.id, next);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(): Promise<void> {
    setBusy(true);
    try {
      await onRemove(item.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex gap-4 py-5">
      {/* Thumbnail */}
      <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
        {item.thumbnail ? (
          <Image
            src={item.thumbnail}
            alt={item.title}
            width={80}
            height={80}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-gray-300">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 10.5h.008v.008H13.5V10.5zm-4.5 0h.008v.008H9V10.5z"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col gap-1 min-w-0">
        <h3 className="text-sm font-medium text-gray-900 truncate">{item.title}</h3>
        {item.sku && (
          <p className="text-xs text-gray-400">SKU: {item.sku}</p>
        )}
        {Object.entries(item.options ?? {}).length > 0 && (
          <p className="text-xs text-gray-500">
            {Object.entries(item.options).map(([k, v]) => `${k}: ${v}`).join(' · ')}
          </p>
        )}
        <p className="text-sm font-semibold text-gray-900 mt-auto">{fmtPrice(item.price)}</p>
      </div>

      {/* Qty + remove */}
      <div className="flex flex-col items-end justify-between">
        {/* Quantity stepper */}
        <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
          <button
            type="button"
            disabled={busy || item.quantity <= 1}
            onClick={() => void handleQty(-1)}
            aria-label="Decrease quantity"
            className="px-2.5 py-1 text-gray-600 hover:bg-gray-100 disabled:opacity-40 transition-colors"
          >
            −
          </button>
          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleQty(1)}
            aria-label="Increase quantity"
            className="px-2.5 py-1 text-gray-600 hover:bg-gray-100 disabled:opacity-40 transition-colors"
          >
            +
          </button>
        </div>

        {/* Line total */}
        <p className="text-sm font-semibold text-gray-900">
          {fmtPrice(item.price * item.quantity)}
        </p>

        {/* Remove */}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRemove()}
          aria-label={`Remove ${item.title}`}
          className="text-xs text-red-500 hover:text-red-700 disabled:opacity-40 transition-colors"
        >
          Remove
        </button>
      </div>
    </li>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function CartPage(): JSX.Element {
  const router = useRouter();
  const { items, subtotal, totalItems, isLoading, updateItem, removeItem, clearCart } =
    useCart();

  const [clearing, setClearing] = useState(false);

  async function handleClear(): Promise<void> {
    setClearing(true);
    try {
      await clearCart();
    } finally {
      setClearing(false);
    }
  }

  // ── Loading state ────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
        <p className="mt-4 text-gray-500">Loading cart…</p>
      </div>
    );
  }

  // ── Empty state ──────────────────────────────────────────────────────────

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <svg
          className="mx-auto h-20 w-20 text-gray-200"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1}
            d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
          />
        </svg>
        <h1 className="mt-6 text-2xl font-semibold text-gray-900">Your cart is empty</h1>
        <p className="mt-2 text-gray-500">Browse our products and add something you like.</p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
        >
          Continue shopping
        </Link>
      </div>
    );
  }

  // ── Filled cart ──────────────────────────────────────────────────────────

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900">
        Shopping Cart
        <span className="ml-2 text-base font-normal text-gray-400">
          ({totalItems} {totalItems === 1 ? 'item' : 'items'})
        </span>
      </h1>

      <div className="mt-8 lg:grid lg:grid-cols-12 lg:gap-8">
        {/* Cart item list */}
        <section aria-label="Cart items" className="lg:col-span-7">
          <ul role="list" className="divide-y divide-gray-100">
            {items.map((item) => (
              <CartRow
                key={item.id}
                item={item}
                onUpdate={updateItem}
                onRemove={removeItem}
              />
            ))}
          </ul>

          {/* Clear cart */}
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClear()}
              className="text-sm text-red-500 hover:text-red-700 disabled:opacity-40 transition-colors"
            >
              {clearing ? 'Clearing…' : 'Clear cart'}
            </button>
          </div>
        </section>

        {/* Order summary */}
        <aside
          aria-label="Order summary"
          className="mt-8 lg:col-span-5 lg:mt-0"
        >
          <div className="rounded-2xl border border-gray-100 bg-gray-50 p-6">
            <h2 className="text-base font-semibold text-gray-900">Order summary</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Subtotal</dt>
                <dd className="font-medium text-gray-900">{fmtPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Shipping</dt>
                <dd className="text-gray-500">Calculated at checkout</dd>
              </div>
              <div className="border-t border-gray-200 pt-3 flex justify-between">
                <dt className="font-semibold text-gray-900">Estimated total</dt>
                <dd className="font-bold text-gray-900">{fmtPrice(subtotal)}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => router.push('/checkout')}
              className="mt-6 w-full rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
            >
              Proceed to checkout →
            </button>

            <Link
              href="/"
              className="mt-3 block text-center text-sm text-primary-600 hover:underline"
            >
              Continue shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
