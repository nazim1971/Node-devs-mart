/**
 * ProductCard — reusable server component.
 *
 * Used on: Homepage, Category page, Search results.
 * Renders a product thumbnail, title, price, compare-price badge,
 * discount percentage, and out-of-stock overlay.
 */

import Image from 'next/image';
import Link from 'next/link';

import type { SfProductListItem } from '../../lib/storefront-api';
import { formatPrice, percentOff } from '../../lib/format';

interface Props {
  product: SfProductListItem;
  currency: string;
}

export function ProductCard({ product, currency }: Props): JSX.Element {
  const price = formatPrice(product.price, currency);
  const comparePrice = product.compare_price
    ? formatPrice(product.compare_price, currency)
    : null;
  const discount = product.compare_price
    ? percentOff(product.price, product.compare_price)
    : 0;

  return (
    <Link
      href={`/product/${product.slug}`}
      className="group rounded-xl border border-gray-100 overflow-hidden hover:border-primary-200 hover:shadow-md transition-all bg-white"
    >
      {/* Thumbnail */}
      <div className="relative aspect-square bg-gray-50 overflow-hidden">
        {product.thumbnail ? (
          <Image
            src={product.thumbnail}
            alt={product.title}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-200">
            <svg
              className="w-16 h-16"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 10.5h.008v.008H13.5V10.5z"
              />
            </svg>
          </div>
        )}

        {/* Discount badge */}
        {discount > 0 && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
            -{discount}%
          </span>
        )}

        {/* Out-of-stock overlay */}
        {product.stock === 0 && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
            <span className="text-xs font-semibold text-gray-500 bg-white px-3 py-1 rounded-full border">
              Out of stock
            </span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <h3 className="text-sm font-medium text-gray-900 leading-snug line-clamp-2 group-hover:text-primary-700 transition-colors">
          {product.title}
        </h3>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-base font-semibold text-gray-900">{price}</span>
          {comparePrice && (
            <span className="text-xs text-gray-400 line-through">{comparePrice}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
