'use client';

/**
 * VariantSelector — client component.
 *
 * Renders variant option groups (size, color, etc.) as button matrices.
 * When a variant is selected its price and stock is highlighted below.
 */

import { useState } from 'react';
import { formatPrice } from '../../lib/format';

interface Variant {
  id: string;
  title: string;
  sku: string | null;
  price: string;
  stock: number;
  options: Record<string, string> | null;
}

interface Props {
  variants: Variant[];
  currency: string;
}

export function VariantSelector({ variants, currency }: Props): JSX.Element {
  const [selectedId, setSelectedId] = useState(variants[0]?.id ?? '');

  // Build option groups: { size: ['S', 'M', 'L'], color: ['Red', 'Blue'] }
  const optionGroups = variants.reduce<Record<string, string[]>>((acc, v) => {
    for (const [key, val] of Object.entries(v.options ?? {})) {
      if (!acc[key]) acc[key] = [];
      if (!acc[key].includes(val)) acc[key].push(val);
    }
    return acc;
  }, {});

  const selected = variants.find((v) => v.id === selectedId);

  // No structured options — fall back to a plain dropdown
  if (Object.keys(optionGroups).length === 0) {
    return (
      <div>
        <label htmlFor="variant-select" className="text-sm font-semibold text-gray-700 block mb-2">
          Variant
        </label>
        <select
          id="variant-select"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
        >
          {variants.map((v) => (
            <option key={v.id} value={v.id} disabled={v.stock === 0}>
              {v.title} — {formatPrice(v.price, currency)}
              {v.stock === 0 ? ' (Out of stock)' : ''}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {Object.entries(optionGroups).map(([optionKey, values]) => (
        <div key={optionKey}>
          <p className="text-sm font-semibold text-gray-700 mb-2 capitalize">{optionKey}</p>
          <div className="flex flex-wrap gap-2">
            {values.map((val) => {
              // Find the variant matching this option value (exact match)
              const match = variants.find((v) => v.options?.[optionKey] === val);
              const isSelected = match?.id === selectedId;
              const outOfStock = match ? match.stock === 0 : false;

              return (
                <button
                  key={val}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    if (match) setSelectedId(match.id);
                  }}
                  className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    isSelected
                      ? 'bg-primary-600 text-white border-primary-600'
                      : outOfStock
                        ? 'bg-gray-50 text-gray-300 border-gray-100 cursor-not-allowed line-through'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-primary-400 hover:text-primary-700'
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Selected variant summary */}
      {selected && (
        <p className="text-sm text-gray-500">
          Price:{' '}
          <span className="font-semibold text-gray-900">
            {formatPrice(selected.price, currency)}
          </span>
          {selected.stock > 0 ? ` · ${selected.stock} in stock` : ' · Out of stock'}
        </p>
      )}
    </div>
  );
}
