'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FOUND_VIA_SWIPE } from '@/components/app/HomeStick';

/** When this visit found it (performance.now()), if it did. */
let foundAt = -Infinity;

/** This device has had its "You found it" (once, ever). */
export const FOUND_SEEN = 'village:found-builders';

/**
 * The Builders page's one-time "You found it" (Build 23, docs/home-button.md): the first time someone reaches the page
 * by swiping down on the Home button, a small warm note says they found the builders' corner. Then never again on this
 * device. It fades in (no movement under reduced motion), and goes after a few seconds or on its ×.
 */
export function FoundIt({ gameTitle }: { gameTitle: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(FOUND_VIA_SWIPE) === '1') {
        sessionStorage.removeItem(FOUND_VIA_SWIPE);
        if (localStorage.getItem(FOUND_SEEN) !== '1') {
          localStorage.setItem(FOUND_SEEN, '1');
          foundAt = performance.now();
        }
      }
    } catch { return; }
    // Shown only on the visit it was found on: a moment's grace for React running this twice while developing; later
    // runs (Next shows a page you left again when you come back) put the note away.
    const now = performance.now() - foundAt < 1000;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read from this tab's storage after the page shows
    setShow(now);
    if (!now) return;
    const t = setTimeout(() => setShow(false), 6000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div role="status" data-found-it className="found-it flex items-start gap-3 rounded-2xl px-4 py-3">
      <span aria-hidden="true" className="found-it-star text-lg leading-6">✦</span>
      <p className="min-w-0 flex-1 text-sm leading-6">
        <span className="font-display text-base">You found it.</span>{' '}
        A swipe down on Home always brings you here: the players who built {gameTitle}&apos;s app, and the creators they credit.
      </p>
      <button type="button" onClick={() => setShow(false)} aria-label="Close" className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
