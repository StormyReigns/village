'use client';

import { lazy, Suspense, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { useHistorySheet } from '@/components/useHistorySheet';
import { Tip } from '@/components/Tip';
import type { Place } from '@/lib/chat-data';
import { placeCode } from '@/lib/chat-search';
import { holdScroll } from '@/lib/scroll-lock';

const SearchSheet = lazy(() => import('./SearchSheet'));

/** The magnifying glass on a forum's line: the search, starting on this forum (docs/forums.md, "Search"). */
export function SearchButton({ place }: { place: Place }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const step = useHistorySheet(open, useCallback(() => setOpen(false), []));
  const here = placeCode(place);
  return (
    <>
      <Tip text="Search" className="shrink-0">
        <button type="button" aria-label="Search" aria-haspopup="dialog" onClick={() => { holdScroll(); setOpen(true); step.push(); }}
          className="tap tap-room grid size-8 place-items-center rounded-full text-ink hover:bg-ink/10"><Search size={18} aria-hidden="true" /></button>
      </Tip>
      {open && <Suspense fallback={null}><SearchSheet here={here} only={here} onClose={step.close} onGo={(href) => { step.leave(); router.replace(href); }} /></Suspense>}
    </>
  );
}
