'use client';

import { Search } from 'lucide-react';
import { Tip } from '@/components/Tip';
import type { Place } from '@/lib/chat-data';
import { placeCode } from '@/lib/chat-search';
import { openSearch } from './SearchHost';

/** The magnifying glass on a forum's line: the search, starting on this forum (docs/forums.md, "Search"). */
export function SearchButton({ place }: { place: Place }) {
  const here = placeCode(place);
  return (
    <Tip text="Search" className="shrink-0">
      <button type="button" aria-label="Search" aria-haspopup="dialog" onClick={() => openSearch({ here, only: here })}
        className="tap tap-room grid size-8 place-items-center rounded-full text-ink hover:bg-ink/10"><Search size={18} aria-hidden="true" /></button>
    </Tip>
  );
}
