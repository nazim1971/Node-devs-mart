/**
 * Tenant not-found page
 *
 * Rendered when the middleware can't resolve a tenant for the current domain.
 * Intentionally plain (no tenant theme) because there's no store context.
 */
export default function NotFoundPage(): JSX.Element {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
      <div className="text-center max-w-md">
        {/* Platform logo placeholder */}
        <div className="w-16 h-16 rounded-2xl bg-gray-200 mx-auto mb-6 flex items-center justify-center">
          <svg
            className="w-8 h-8 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 2.189a3 3 0 01-.621 4.72"
            />
          </svg>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-3">Store not found</h1>
        <p className="text-gray-500 text-sm leading-relaxed">
          The store you&apos;re looking for doesn&apos;t exist or is no longer active.
          Check the URL and try again.
        </p>

        <div className="mt-8 p-4 rounded-xl bg-gray-100 text-xs text-gray-400 font-mono break-all">
          {/* Show the requested host — populated client-side */}
          <span id="not-found-host" suppressHydrationWarning>
            {typeof window !== 'undefined' ? window.location.host : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
