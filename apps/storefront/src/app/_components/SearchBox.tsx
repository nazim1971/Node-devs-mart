'use client';

/**
 * SearchBox — client component.
 *
 * Renders a search form that navigates to /search?q=<query> on submit.
 * Implemented as a controlled input to keep search query in the URL (sharable).
 */

import { useRouter } from 'next/navigation';
import { useRef } from 'react';

interface Props {
  initialQuery: string;
}

export function SearchBox({ initialQuery }: Props): JSX.Element {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const q = inputRef.current?.value.trim() ?? '';
    if (q) {
      router.push(`/search?q=${encodeURIComponent(q)}`);
    } else {
      router.push('/search');
    }
  }

  return (
    <form onSubmit={handleSubmit} role="search" className="flex gap-2">
      <input
        ref={inputRef}
        type="search"
        name="q"
        defaultValue={initialQuery}
        placeholder="Search products…"
        autoFocus={!initialQuery}
        aria-label="Search products"
        className="flex-1 rounded-full border border-gray-200 px-5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent"
      />
      <button
        type="submit"
        className="px-6 py-3 rounded-full bg-primary-600 text-white font-semibold text-sm hover:bg-primary-700 transition-colors shadow"
      >
        Search
      </button>
    </form>
  );
}
