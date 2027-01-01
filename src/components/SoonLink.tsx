'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ComponentProps } from 'react';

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

/**
 * For the one such screen people should never wait for, a game's forum: fetched whole once the page has loaded and the browser
 * has nothing better to do, so it's never in the page's own way. A touch alone was too late: on a slowed phone the forum took
 * 1.45 s to draw, not 0.89 (2027-01-01). Not on a phone asked to save data: there it waits for the touch. `null`: nothing.
 */
export function useFetchWhenIdle(href: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (!href || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let timer: ReturnType<typeof setTimeout> | undefined, idle: number | undefined;
    const go = () => router.prefetch(href, { kind: 'full' });
    // An iPhone has no requestIdleCallback.
    const soon = () => { if ('requestIdleCallback' in window) idle = requestIdleCallback(go, { timeout: 4000 }); else timer = setTimeout(go, 1500); };
    if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true });
    return () => { window.removeEventListener('load', soon); clearTimeout(timer); if (idle !== undefined) cancelIdleCallback(idle); };
  }, [router, href]);
}
