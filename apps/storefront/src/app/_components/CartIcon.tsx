'use client';

import Link from 'next/link';

import { useCart } from '../_providers/CartProvider';

/**
 * CartIcon — shows the shopping cart link with a live item-count badge.
 * Must be a client component because it reads from CartContext.
 */
export function CartIcon(): JSX.Element {
  const { totalItems } = useCart();

  return (
    <Link
      href="/cart"
      aria-label={totalItems > 0 ? `Cart, ${totalItems} item${totalItems !== 1 ? 's' : ''}` : 'Cart'}
      className="relative p-2 rounded-full text-gray-500 hover:text-primary-600 hover:bg-gray-100 transition-colors"
    >
      {/* Shopping-cart icon */}
      <svg
        className="w-5 h-5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.8}
        aria-hidden
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
        />
      </svg>

      {/* Item count badge */}
      {totalItems > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white leading-none"
        >
          {totalItems > 99 ? '99+' : totalItems}
        </span>
      )}
    </Link>
  );
}
