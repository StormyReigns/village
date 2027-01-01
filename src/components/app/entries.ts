'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { stopGlide } from '@/lib/scroll-lock';
import { useAddress } from '@/components/useAddress';

// Small helpers shared by the game app's Blocks.

const TINTS = ['bg-leaf-soft text-leaf', 'bg-sky-soft text-sky', 'bg-berry-soft text-berry', 'bg-sun-soft text-sun', 'bg-plum-soft text-plum', 'bg-teal-soft text-teal'];
const TINT_NAMES = ['leaf', 'sky', 'berry', 'sun', 'plum', 'teal'];

/** The same steady color as tintFor, as a CSS color (for pieces outside a Page). */
export function colorFor(word: string) {
  let h = 0;
  for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `var(--${TINT_NAMES[h % TINT_NAMES.length]})`;
}

/** A steady soft color for a word, so each group or type gets its own tint. */
export function tintFor(word: string) {
  let h = 0;
  for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** The letters inside an entry's piece, skipping small words (src/lib/initials.ts, tested). */
export { initials } from '@/lib/initials';

/** Whether an entry shows for the player's route, and its words as search sees them (src/lib/app-search.ts, tested). */
export { entryText, onRoute, textIn } from '@/lib/app-search';

/**
 * Which entry's details are open, kept in the address (?e=block.entry) so links can be
 * shared and the phone's back button closes the panel.
 */
/** The entry a share link opens ("block.entry"), known before the address says so. */
export const OpenFirst = createContext<string | null>(null);

/**
 * The open entry, where it's drawn in the page itself (a guide): a share link's is there from the server on, instead of the list
 * first and the guide once the scripts have run (Build 59). As soon as the address names one, the address is what counts.
 */
export function useOpenHere() {
  const at = useOpenEntry(), given = useContext(OpenFirst);
  const [first, setFirst] = useState(given);
  if (first && at.open) setFirst(null);
  return { ...at, open: at.open ?? first };
}

/** Opens an entry by its key ("block.entry"), or closes the open one: the address's `e`. For code with no need to know which is open. */
export function setOpenEntry(key: string | null, how: 'push' | 'replace' = 'push', /** It's shown in the page itself (a cast's profile), not as a card over it. */ inPage = false) {
  // Opening: a page still gliding from a flick stops now, in the tap (src/lib/scroll-lock.ts). A card then holds it
  // still as it's drawn; an entry that opens in the page (an Items row, a guide) leaves it free.
  if (key && how === 'push') stopGlide();
  const url = new URL(window.location.href);
  if (key) url.searchParams.set('e', key);
  else url.searchParams.delete('e');
  // A step belongs to the guide that was open.
  url.searchParams.delete('step');
  if (how === 'push') window.history.pushState({ villageEntry: Boolean(key) }, '', url);
  // A fresh state object, never Next's own: Next ignores updates that carry its internal
  // state, so the page wouldn't notice the change.
  else window.history.replaceState({ villageEntry: Boolean(window.history.state?.villageEntry), ...(inPage && { villageInPage: true }) }, '', url);
}
/** Whether what's open was tapped open on this page, so closing it is a step back; not come to by a link. */
export const tappedOpen = () => Boolean(window.history.state?.villageEntry);
/** Whether it's shown in the page itself. */
export const openInPage = () => Boolean(window.history.state?.villageInPage);

export function useOpenEntry() {
  const open = useAddress().get('e');
  const set = setOpenEntry;
  const close = useCallback(() => {
    // Opened from this page: step back, so Back and Close agree. Opened from a link: just drop it.
    if (tappedOpen()) window.history.back();
    else set(null, 'replace');
  }, [set]);
  return { open, set, close };
}

export interface Recent { href: string; name: string; where: string }

const RECENT = 'village:recent';
/** Remembers the last few entries opened on this device, for "Pick up where you left off". */
export function rememberEntry(gameId: string, item: Recent) {
  try {
    const key = `village:${gameId}:recent`;
    const list: Recent[] = JSON.parse(localStorage.getItem(key) ?? '[]');
    localStorage.setItem(key, JSON.stringify([item, ...list.filter((r) => r.href !== item.href)].slice(0, 8)));
    window.dispatchEvent(new Event(RECENT));
  } catch { /* storage unavailable */ }
}

const NONE_RECENT: Recent[] = [];
/** The same list, following along as cards are opened: for the Home button's search, which stays on the page. */
export function useRecentNow(gameId: string): Recent[] {
  const saved = useSyncExternalStore(
    (cb) => { window.addEventListener(RECENT, cb); return () => window.removeEventListener(RECENT, cb); },
    () => { try { return localStorage.getItem(`village:${gameId}:recent`); } catch { return null; } },
    () => null,
  );
  return useMemo(() => { try { return saved ? JSON.parse(saved) : NONE_RECENT; } catch { return NONE_RECENT; } }, [saved]);
}

export function useRecent(gameId: string) {
  const [recent, setRecent] = useState<Recent[]>([]);
  // Before the screen is drawn, so the home doesn't show a newcomer's for a moment first.
  useLayoutEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      setRecent(JSON.parse(localStorage.getItem(`village:${gameId}:recent`) ?? '[]'));
    } catch { /* storage unavailable */ }
  }, [gameId]);
  return recent;
}

/** Your marks in a game, on this device and in your account (play-store.ts). */
export { dropTicks, useTicks } from './play-store';
