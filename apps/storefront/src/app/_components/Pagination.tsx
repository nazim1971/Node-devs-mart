/**
 * Pagination — server component.
 *
 * Renders page number links using the current URL's search params,
 * preserving all existing query string params while updating ?page=.
 */

import Link from 'next/link';

interface Props {
  currentPage: number;
  totalPages: number;
  /** Extra query params to preserve (e.g. sort, filters) — pass searchParams directly */
  baseParams?: Record<string, string>;
}

export function Pagination({ currentPage, totalPages, baseParams = {} }: Props): JSX.Element {
  const pages = buildPageRange(currentPage, totalPages);

  function buildHref(page: number): string {
    const params = new URLSearchParams(baseParams);
    params.set('page', String(page));
    return `?${params.toString()}`;
  }

  return (
    <nav className="flex items-center justify-center gap-1" aria-label="Pagination">
      {currentPage > 1 && (
        <PageLink href={buildHref(currentPage - 1)} label="←" ariaLabel="Previous page" />
      )}

      {pages.map((page, i) =>
        page === null ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: ellipsis positions are stable
          <span key={`ellipsis-${i}`} className="px-2 text-gray-400 text-sm select-none">
            …
          </span>
        ) : (
          <PageLink
            key={page}
            href={buildHref(page)}
            label={String(page)}
            active={page === currentPage}
            ariaLabel={`Page ${page}`}
          />
        ),
      )}

      {currentPage < totalPages && (
        <PageLink href={buildHref(currentPage + 1)} label="→" ariaLabel="Next page" />
      )}
    </nav>
  );
}

function PageLink({
  href,
  label,
  active,
  ariaLabel,
}: {
  href: string;
  label: string;
  active?: boolean;
  ariaLabel: string;
}): JSX.Element {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      aria-current={active ? 'page' : undefined}
      className={`min-w-[2.25rem] h-9 flex items-center justify-center rounded-lg text-sm font-medium border transition-colors ${
        active
          ? 'bg-primary-600 text-white border-primary-600 pointer-events-none'
          : 'bg-white text-gray-700 border-gray-200 hover:border-primary-300 hover:text-primary-700'
      }`}
    >
      {label}
    </Link>
  );
}

/** Build a smart page range with ellipsis — always shows first/last + neighbours of current */
function buildPageRange(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, null, total];
  if (current >= total - 3)
    return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, current - 1, current, current + 1, null, total];
}
