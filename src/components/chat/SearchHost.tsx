'use client';

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useHistorySheet } from '@/components/useHistorySheet';
import type { KeptSearch } from '@/lib/chat-search';
import { sameStop } from '@/lib/chat-trail';
import { holdScroll, pageScrollY, scrollPageTo } from '@/lib/scroll-lock';

const SearchSheet = lazy(() => import('./SearchSheet'));

interface Opening {
  /** The place you're in (placeCode), or '' outside any. */
  here: string;
  /** Just this place, to start with. */
  only?: string;
  /** A result was picked: whatever the search was opened over goes too. */
  onLeave?: () => void;
}
let show: ((o: Opening) => void) | null = null;
/** Opens the search, from a forum's line or the forum home. */
export const openSearch = (o: Opening) => show?.(o);

/**
 * The one search, once for the whole site (in the root layout), so it outlives the page under it. It's a step in the browser's
 * history. Picking a result leaves its words, chips and place in that step, so Back from the result is the search as it was,
 * and Back again what it was opened over (docs/forums.md, "Search").
 */
export function SearchHost() {
  const router = useRouter();
  const [view, setView] = useState<(Opening & { kept?: KeptSearch }) | null>(null);
  const { push, adopt, close, leave } = useHistorySheet(view !== null, useCallback(() => setView(null), []));
  useEffect(() => {
    show = (o) => { holdScroll(); setView(o); push(); };
    const again = () => {
      const kept = (window.history.state as { villageSearch?: KeptSearch } | null)?.villageSearch;
      if (kept && adopt()) setView({ here: kept.here, kept });
    };
    // After every sheet has heard about the step back.
    const onPop = () => setTimeout(again);
    again();
    window.addEventListener('popstate', onPop);
    return () => { show = null; window.removeEventListener('popstate', onPop); };
  }, [push, adopt]);
  // The page under it was left this far down; the sheet, which holds it still, opened before it was back.
  const y = view?.kept?.y;
  useEffect(() => { if (y !== undefined) scrollPageTo(y); }, [y]);
  if (!view) return null;
  return (
    <Suspense fallback={null}>
      <SearchSheet here={view.here} only={view.only} kept={view.kept} onClose={close}
        onGo={(href, kept) => {
          // A chat under it opens where it was left, too.
          sameStop();
          window.history.replaceState({ ...window.history.state, villageSearch: { ...kept, y: pageScrollY() } }, '');
          view.onLeave?.();
          leave();
          router.push(href);
        }} />
    </Suspense>
  );
}
