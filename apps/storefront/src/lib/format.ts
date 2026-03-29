/**
 * Price / number formatting helpers for the storefront.
 * Pure functions — safe for both Server and Client Components.
 */

/**
 * Format a numeric price string (from the API) as a locale currency string.
 * Falls back gracefully if the value is not a valid number.
 */
export function formatPrice(price: string | number, currency: string): string {
  const num = typeof price === 'string' ? parseFloat(price) : price;
  if (Number.isNaN(num)) return String(price);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(num);
  } catch {
    // Fallback for unrecognised currency codes
    return `${currency} ${num.toFixed(2)}`;
  }
}

/**
 * Calculate the percentage discount between a sale price and a compare-at price.
 * Returns 0 if compare price is missing or not higher than sale price.
 */
export function percentOff(price: string, comparePrice: string): number {
  const p = parseFloat(price);
  const cp = parseFloat(comparePrice);
  if (!cp || cp <= p) return 0;
  return Math.round(((cp - p) / cp) * 100);
}
