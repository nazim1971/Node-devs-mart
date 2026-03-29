'use client';

/**
 * CategoryFilters — client component.
 *
 * Renders sort-by options and a min/max price range filter.
 * All changes push to the URL via router.push(), which triggers a new
 * Server Component render with the updated searchParams.
 */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

const SORT_OPTIONS = [
  { label: 'Newest', value: 'createdAt:desc' },
  { label: 'Price: Low to High', value: 'price:asc' },
  { label: 'Price: High to Low', value: 'price:desc' },
  { label: 'Name A–Z', value: 'title:asc' },
] as const;

interface Props {
  currentSort: string;
  minPrice: string;
  maxPrice: string;
}

export function CategoryFilters({ currentSort, minPrice, maxPrice }: Props): JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete('page'); // always reset to page 1 when changing filters
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams],
  );

  const hasActiveFilters =
    currentSort !== 'createdAt:desc' || Boolean(minPrice) || Boolean(maxPrice);

  return (
    <div className="space-y-6">
      {/* ── Sort ── */}
      <div>
        <h3 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">
          Sort by
        </h3>
        <div className="space-y-1">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateParam('sort', opt.value)}
              className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                currentSort === opt.value
                  ? 'bg-primary-50 text-primary-700 font-semibold'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Price range ── */}
      <div>
        <h3 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">
          Price range
        </h3>
        <div className="flex items-center gap-2">
          <input
            type="number"
            placeholder="Min"
            defaultValue={minPrice}
            min={0}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            onBlur={(e) => updateParam('minPrice', e.currentTarget.value)}
          />
          <span className="text-gray-400 text-xs flex-shrink-0">–</span>
          <input
            type="number"
            placeholder="Max"
            defaultValue={maxPrice}
            min={0}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            onBlur={(e) => updateParam('maxPrice', e.currentTarget.value)}
          />
        </div>
      </div>

      {/* ── Clear all ── */}
      {hasActiveFilters && (
        <button
          type="button"
          onClick={() => router.push(pathname)}
          className="text-xs text-primary-600 hover:underline"
        >
          Clear all filters
        </button>
      )}
    </div>
  );
}
