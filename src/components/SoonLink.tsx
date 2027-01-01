'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';

/**
 * A link to another part of the site (the Workshop, the forums, the front page, your account), fetched as a finger or the
 * mouse reaches it. A plain Link fetches where it leads as soon as it's on the screen, scripts and all, and these sit in
 * every game Page's header: a third of what a Page sent was screens nobody had opened (audit A9-2, 2027-01-01). With
 * `prefetch={false}` alone Next doesn't fetch on a touch either, so the first tap would wait for all of it: this asks itself.
 *
 * A link that a sheet catches (a Block's "+", a pencil) never leaves the page, so it's a plain Link with `prefetch={false}`.
 * The game's own Pages keep Next's way: they're the likely next tap, and share this Page's scripts. rules.test.ts checks.
 */
export function SoonLink({ href, onTouchStart, onMouseEnter, ...rest }: Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & { href: string }) {
  const router = useRouter();
  return <Link {...rest} href={href} prefetch={false}
    onTouchStart={(e) => { onTouchStart?.(e); router.prefetch(href); }}
    onMouseEnter={(e) => { onMouseEnter?.(e); router.prefetch(href); }} />;
}
