import Image from 'next/image';
import Link from 'next/link';

import type { StorefrontTenantData } from '../../lib/tenant';

import { CartIcon } from './CartIcon';

interface HeaderProps {
  store: StorefrontTenantData['store'];
  categories: Array<{ id: string; name: string; slug: string }>;
}

export function Header({ store, categories }: HeaderProps): JSX.Element {
  const topCategories = categories.slice(0, 6);

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
      {/* Top bar: logo + cart */}
      <div
        className={[
          'mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16',
          'max-w-7xl',
        ].join(' ')}
      >
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 flex-shrink-0">
          {store.logoUrl ? (
            <Image
              src={store.logoUrl}
              alt={store.name}
              width={120}
              height={32}
              className="h-8 w-auto object-contain"
            />
          ) : (
            <span className="text-xl font-bold text-primary-600 tracking-tight">
              {store.name}
            </span>
          )}
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          {topCategories.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="text-sm font-medium text-gray-600 hover:text-primary-600 transition-colors"
            >
              {cat.name}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-3">
          {/* Search */}
          <Link
            href="/search"
            aria-label="Search"
            className="p-2 rounded-full text-gray-500 hover:text-primary-600 hover:bg-gray-100 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
          </Link>

          {/* Cart — client component with live item-count badge */}
          <CartIcon />

          {/* Mobile menu toggle — expanded in Step 10 */}
          <button
            type="button"
            aria-label="Open menu"
            className="md:hidden p-2 rounded-full text-gray-500 hover:bg-gray-100 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
        </div>
      </div>

      {/* Category nav strip — mobile horizontal scroll */}
      {topCategories.length > 0 && (
        <div className="border-t border-gray-100 md:hidden overflow-x-auto">
          <div className="flex gap-0 px-4">
            {topCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="flex-shrink-0 px-3 py-2.5 text-sm text-gray-600 hover:text-primary-600 whitespace-nowrap border-b-2 border-transparent hover:border-primary-500 transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
