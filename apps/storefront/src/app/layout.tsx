/**
 * Root layout for the multi-tenant storefront.
 *
 * On every server render:
 *  1. Reads x-tenant-data from middleware-injected request headers
 *  2. Generates dynamic <title> and <meta> from store settings
 *  3. Injects a per-tenant <style> block with CSS custom properties
 *     so Tailwind utility classes (bg-primary-500, font-sans, etc.)
 *     pick up the correct brand colours and typography.
 *  4. Renders the shared Header and Footer around {children}.
 *
 * All of step 1-4 is zero-JS — pure server-side rendering.
 */

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Script from 'next/script';

import '../globals.css';
import { fetchCategories } from '../lib/storefront-api';
import { buildThemeCss, decodeTenantHeader, TENANT_DATA_HEADER } from '../lib/tenant';

import { Footer } from './_components/Footer';
import { Header } from './_components/Header';
import { Providers } from './providers';

// ── Dynamic metadata derived from store settings ──────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const data = decodeTenantHeader(encoded);

  if (!data) {
    return {
      title: { template: '%s | Store', default: 'Store' },
      description: 'Online store',
    };
  }

  return {
    title: {
      template: `%s | ${data.store.name}`,
      default: data.store.name,
    },
    description: data.store.description ?? `Shop at ${data.store.name}`,
    icons: data.store.faviconUrl ? { icon: data.store.faviconUrl } : undefined,
    openGraph: {
      siteName: data.store.name,
      type: 'website',
    },
  };
}

// ── Root layout ───────────────────────────────────────────────────────────────

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<JSX.Element> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  // Build inline CSS vars from tenant theme settings
  const themeCss = tenantData
    ? buildThemeCss(tenantData.store.theme)
    : '';

  // Load top-level categories for the navigation bar
  const categories = tenantData
    ? await fetchCategories(tenantData.tenant.id).catch(() => [])
    : [];

  const lang = tenantData?.store.language ?? 'en';

  // Sanitise analytics IDs — GA4 is G-ALPHANUM, Pixel is numeric only.
  // IDs originate from admin settings (not user input at runtime), but
  // we validate format here as a defence-in-depth measure.
  const ga4Id = /^G-[A-Z0-9]{4,20}$/i.test(tenantData?.store.analyticsSettings?.ga4Id ?? '')
    ? (tenantData!.store.analyticsSettings.ga4Id as string)
    : null;
  const fbPixelId = /^\d{1,20}$/.test(tenantData?.store.analyticsSettings?.fbPixelId ?? '')
    ? (tenantData!.store.analyticsSettings.fbPixelId as string)
    : null;

  return (
    <html lang={lang}>
      <head>
        {/* Preconnect to Google Fonts for whichever font the tenant chose */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {tenantData && (
          <link
            rel="stylesheet"
            href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(
              tenantData.store.theme.fontFamily,
            )}:wght@400;500;600;700&display=swap`}
          />
        )}
        {/* Per-tenant CSS custom properties */}
        {themeCss && (
          <style
            id="tenant-theme"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: controlled server-only string contains no user HTML
            dangerouslySetInnerHTML={{ __html: themeCss }}
          />
        )}

        {/* ── Google Analytics 4 ─────────────────────────────────────── */}
        {ga4Id && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">{`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${ga4Id}', { anonymize_ip: true });
            `}</Script>
          </>
        )}

        {/* ── Facebook Pixel ─────────────────────────────────────────── */}
        {fbPixelId && (
          <Script id="fb-pixel" strategy="afterInteractive">{`
            !function(f,b,e,v,n,t,s){
              if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)
            }(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${fbPixelId}');
            fbq('track', 'PageView');
          `}</Script>
        )}
      </head>
      <body className="font-sans antialiased flex flex-col min-h-screen bg-white text-gray-900">
        <Providers
          tenantId={tenantData?.tenant.id ?? ''}
          apiUrl={process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api'}
        >
          {tenantData ? (
            <>
              <Header
                store={tenantData.store}
                categories={categories.map((c) => ({
                  id: c.id,
                  name: c.name,
                  slug: c.slug,
                }))}
              />
              <main className="flex-1">
                {children}
              </main>
              <Footer store={tenantData.store} />
            </>
          ) : (
            /* No tenant context — render children bare (e.g. not-found page) */
            <main className="flex-1">{children}</main>
          )}
        </Providers>
      </body>
    </html>
  );
}

