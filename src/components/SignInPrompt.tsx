'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * "Sign in to …" for visitors: a link to the sign-in page that comes back here.
 * `back` adds to the return address, e.g. "?resume=1" to reopen a form afterwards.
 * `forWhat` tells the sign-in page why, e.g. "send your fix to Hingosh".
 */
export function SignInPrompt({ children, back = '', next, forWhat }: { children: React.ReactNode; back?: string; next?: string; forWhat?: string }) {
  const here = usePathname() || '/';
  // `next` is a whole return address instead (the fix sheet comes back to the Workshop, which picks up what was written).
  const path = next ?? here + back;
  const why = forWhat ? `&for=${encodeURIComponent(forWhat)}` : '';
  return (
    <Link href={`/signin?next=${encodeURIComponent(path)}${why}`} className="btn-primary inline-flex rounded-full px-4 py-2 text-sm font-bold">
      {children}
    </Link>
  );
}
