// ── Tenant data types (mirrors API StorefrontTenantResponse) ─────────────────

export interface StorefrontTheme {
  primaryColor: string;
  fontFamily: string;
  layoutMode: 'wide' | 'boxed';
}

export interface StorefrontTenantData {
  tenant: {
    id: string;
    name: string;
    subdomain: string;
    customDomain: string | null;
    status: string;
  };
  store: {
    name: string;
    description: string | null;
    logoUrl: string | null;
    faviconUrl: string | null;
    currency: string;
    language: string;
    contactEmail: string | null;
    contactPhone: string | null;
    socialLinks: Record<string, string>;
    theme: StorefrontTheme;
    analyticsSettings: {
      ga4Id: string | null;
      fbPixelId: string | null;
    };
  };
}

// ── Header name constants (set by middleware, read by RSC) ────────────────────

export const TENANT_HEADER = 'x-tenant-id';
export const TENANT_DATA_HEADER = 'x-tenant-data';

// ── Cookie constants ──────────────────────────────────────────────────────────

export const TENANT_COOKIE = '__mrt_tenant__';
export const TENANT_COOKIE_MAX_AGE = 300; // 5 minutes in seconds

// ── CSS variable generation ───────────────────────────────────────────────────

/**
 * Derive a CSS custom-property block from tenant theme settings.
 * Injected into the <head> as an inline <style> tag by the root layout.
 *
 * We also generate a simple color palette from the primary hex color
 * so Tailwind utility classes (bg-primary-500, etc.) work correctly.
 */
export function buildThemeCss(theme: StorefrontTheme): string {
  const primary = theme.primaryColor.startsWith('#') ? theme.primaryColor : '#3b82f6';

  // Derive a simple 10-shade palette via opacity mixing.
  // This is a lightweight approximation that avoids a color library on Edge.
  const shades = generateShades(primary);

  const lines: string[] = [
    ':root {',
    `  --font-sans: '${sanitizeCssValue(theme.fontFamily)}', system-ui, sans-serif;`,
    `  --color-primary-50:  ${shades[50]};`,
    `  --color-primary-100: ${shades[100]};`,
    `  --color-primary-200: ${shades[200]};`,
    `  --color-primary-300: ${shades[300]};`,
    `  --color-primary-400: ${shades[400]};`,
    `  --color-primary-500: ${shades[500]};`,
    `  --color-primary-600: ${shades[600]};`,
    `  --color-primary-700: ${shades[700]};`,
    `  --color-primary-800: ${shades[800]};`,
    `  --color-primary-900: ${shades[900]};`,
    `  --color-primary-950: ${shades[950]};`,
    '}',
  ];

  return lines.join('\n');
}

/**
 * Generate a color palette from a single hex color.
 * Uses linear interpolation toward white (lighter) and black (darker).
 */
function generateShades(hex: string): Record<number, string> {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  const mix = (t: number, towards: [number, number, number]) => {
    const mr = Math.round(r + (towards[0] - r) * t);
    const mg = Math.round(g + (towards[1] - g) * t);
    const mb = Math.round(b + (towards[2] - b) * t);
    return `rgb(${mr} ${mg} ${mb})`;
  };

  return {
    50: mix(0.9, [255, 255, 255]),
    100: mix(0.75, [255, 255, 255]),
    200: mix(0.6, [255, 255, 255]),
    300: mix(0.45, [255, 255, 255]),
    400: mix(0.25, [255, 255, 255]),
    500: `rgb(${r} ${g} ${b})`, // base
    600: mix(0.15, [0, 0, 0]),
    700: mix(0.3, [0, 0, 0]),
    800: mix(0.45, [0, 0, 0]),
    900: mix(0.6, [0, 0, 0]),
    950: mix(0.7, [0, 0, 0]),
  };
}

/** Strip anything that would escape a CSS string value */
function sanitizeCssValue(value: string): string {
  return value.replace(/['"\\;{}]/g, '');
}

// ── Decode tenant data from middleware header ─────────────────────────────────

/**
 * Parse the base64-encoded tenant data header injected by middleware.
 * Returns null on any parse failure to allow graceful degradation.
 */
export function decodeTenantHeader(encoded: string | null): StorefrontTenantData | null {
  if (!encoded) return null;
  try {
    const json = Buffer.from(encoded, 'base64').toString('utf-8');
    return JSON.parse(json) as StorefrontTenantData;
  } catch {
    return null;
  }
}
