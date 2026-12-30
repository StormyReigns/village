'use client';

import { lazy, Suspense, useCallback, useState } from 'react';
import { useHistorySheet } from '@/components/useHistorySheet';
import { holdScroll } from '@/lib/scroll-lock';

// A "#" card opens the entry's full card right where it's tapped, as a sheet over the chat (Build 65, docs/forums.md,
// "# cards open in place"). Back, the X, Escape or a swipe down puts it away, and the chat is where it was. The card
// itself is loaded on the first tap (CardSheet.tsx).

/** An entry, as its card is asked for. */
export interface CardAt {
  game: string; page: string;
  /** "block.entry" */
  item: string;
  /** A walkthrough's step to open at ("~ab12cd"). */
  step?: string;
  /** Its page in the app, for when the card can't be opened. */
  href: string;
}

const load = () => import('./CardSheet');
const Sheet = lazy(load);

/** Where a thing's card is, if it's an entry with a card to open. A guide isn't one: it's a page to read, with its own bar for
 *  its steps, so its card and name go to the guide as they always did (Matt, 2026-12-30). */
export function cardAt(t: { game: string; page: { id: string } | null; block: { id: string; type?: string } | null; entry: { id: string } | null; href: string } | null | undefined): CardAt | null {
  if (!t?.page || !t.block || !t.entry || t.block.type === 'guide') return null;
  const step = /[?&]step=([a-z0-9]{6})\b/.exec(t.href)?.[1];
  return { game: t.game, page: t.page.id, item: `${t.block.id}.${t.entry.id}`, step, href: t.href };
}

/**
 * The sheet for one entry's card. `tap` goes on a link to the entry: a plain tap opens the card here, and anything else
 * (a new tab, a middle click) stays the link's. `warm` fetches the card's code ahead of the tap. Draw `sheet` beside the
 * link. With nothing to open (`at` null), `tap` leaves every click to the link.
 */
export function useCardSheet(at: CardAt | null) {
  const [open, setOpen] = useState(false);
  const step = useHistorySheet(open, useCallback(() => setOpen(false), []));
  const tap = (e: React.MouseEvent) => {
    if (!at || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // The page holds still from the tap itself (src/lib/scroll-lock.ts).
    holdScroll();
    setOpen(true);
    step.push();
  };
  const sheet = open && at ? <Suspense fallback={null}><Sheet at={at} onClose={step.close} onLeave={step.leave} /></Suspense> : null;
  return { tap, sheet, warm: at ? warm : undefined, open };
}
const warm = () => { void load(); };
