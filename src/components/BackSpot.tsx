'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { doneRestore, readSpot, saveSpot, spotLabel, wantedRestore } from '@/lib/back-spot';
import { pageScrollY, scrollPageTo } from '@/lib/scroll-lock';

const here = () => window.location.pathname + window.location.search + window.location.hash;

/**
 * In a game's app: keeps this tab's spot (address, a name for it, how far down) for "‹ Back to …" on Village-level
 * pages (BackPill), and puts the scroll back when the pill brings the player here. Renders nothing.
 */
export function BackSpot() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const save = () => {
      const href = here(), prev = readSpot();
      // A page still loading has no title of its own yet: keep the name this spot already has.
      const label = document.title.includes(' · ') || prev?.href !== href ? spotLabel(document.title) : prev.label;
      saveSpot({ href, label, y: Math.round(pageScrollY()) });
    };
    // Back from a Village page: the same spot, scrolled where it was. The page may still be filling in, so it
    // waits for it to grow tall enough (15 seconds at most), and stops if the player scrolls first.
    const y = wantedRestore(here());
    const stops: (() => void)[] = [];
    const stop = () => { while (stops.length) stops.pop()!(); };
    if (y !== null) {
      const room = () => document.documentElement.scrollHeight - window.innerHeight;
      const put = (at: number) => {
        stop();
        doneRestore();
        scrollPageTo(at);
        // Once more a moment later, in case something moved it as the page settled.
        const again = setTimeout(() => { if (Math.abs(window.scrollY - at) > 2) scrollPageTo(at); save(); }, 300);
        stops.push(() => clearTimeout(again));
      };
      const check = () => { if (room() >= y) put(y); };
      const grow = new ResizeObserver(check);
      grow.observe(document.body);
      const cap = setTimeout(() => put(Math.max(0, Math.min(y, room()))), 15000);
      const mine = () => { stop(); doneRestore(); };
      for (const ev of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(ev, mine, { once: true, passive: true });
      stops.push(() => { grow.disconnect(); clearTimeout(cap); for (const ev of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(ev, mine); });
      check();
    }
    // The title follows the page a moment after the address changes.
    const named = setTimeout(save, 300);
    let scrolled: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => { if (scrolled) clearTimeout(scrolled); scrolled = setTimeout(save, 150); };
    // Leaving by a tap (a name, the Workshop, the logo): saved in the tap, before anything moves.
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', save, true);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(named);
      stop();
      if (scrolled) clearTimeout(scrolled);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('click', save, true);
      window.removeEventListener('pagehide', save);
    };
  }, [path, search]);
  return null;
}
