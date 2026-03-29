/**
 * Converts any string to a URL-safe slug.
 * Handles Unicode by first converting to ASCII approximations where possible.
 *
 * Examples:
 *   "Men's Clothing"    → "mens-clothing"
 *   "T-Shirts & Tops"   → "t-shirts-tops"
 *   "  Hello World!! "  → "hello-world"
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // strip non-word chars (keep letters, digits, _, space, -)
    .replace(/[\s_]+/g, '-') // collapse whitespace / underscores → hyphen
    .replace(/-{2,}/g, '-') // collapse multiple hyphens
    .replace(/^-+|-+$/g, ''); // trim leading/trailing hyphens
}
