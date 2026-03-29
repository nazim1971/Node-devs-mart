'use client';

import type { ReactNode } from 'react';

import { CartProvider } from './_providers/CartProvider';

interface ProvidersProps {
  children: ReactNode;
  tenantId: string;
  apiUrl: string;
}

/**
 * Client-side provider tree.
 * Rendered once in layout.tsx wrapping the entire page body.
 * Server-side data (tenantId, apiUrl) is passed as props so
 * server components do not need to be client components.
 */
export function Providers({ children, tenantId, apiUrl }: ProvidersProps): JSX.Element {
  return (
    <CartProvider tenantId={tenantId} apiUrl={apiUrl}>
      {children}
    </CartProvider>
  );
}
