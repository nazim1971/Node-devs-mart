type ClassValue = string | undefined | null | false | 0;

/**
 * Lightweight className merger — avoids a clsx/cx dependency.
 * For Tailwind conflict resolution, swap in `tailwind-merge` in Step 5.
 */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}
