'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, StickyNote, X } from 'lucide-react';
import { BlockIcon, hasIcon } from '@/components/Icon';
import { initials } from '@/components/app/entries';
import { Overlay } from '@/components/Overlay';
import { ScrollRow } from '@/components/ScrollRow';
import { wordColor } from '@/lib/skins';
import { cleanNote, NOTE_MAX, picksFor, type MapThing, type Shelf } from '@/lib/my-map';

/** A thing's symbol, or its first letters: never a picture of it, on the map or in the picker. */
export function ThingMark({ thing, size }: { thing: Pick<MapThing, 'name' | 'symbol'>; size: number }) {
  return thing.symbol && hasIcon(thing.symbol) ? <BlockIcon name={thing.symbol} size={size} strokeWidth={2.6} /> : <>{initials(thing.name)}</>;
}

/** The Block looked in last, so laying out ten habitats picks "Habitats" once. Only while the app is open. */
const lastBlock = new Map<string, string | null>();

/**
 * "What's here?" (docs/blocks/world.md, "My map"): the game's Blocks as chips, then what's in the picked one, narrowed by typing. One
 * tap puts it on the map. Nothing has to be typed. `onNote`: a note of the player's own can go there instead.
 */
export function PinPicker({ gameId, shelves, spoilers, onPick, onNote, onClose }: {
  gameId: string; shelves: Shelf[] | 'loading' | 'failed'; spoilers: boolean; onPick: (t: MapThing) => void; onNote?: (words: string) => void; onClose: () => void;
}) {
  const list = useMemo(() => (Array.isArray(shelves) ? shelves.filter((s) => s.things.length) : []), [shelves]);
  const [only, setOnly] = useState<string | null>(() => lastBlock.get(gameId) ?? null);
  const block = list.some((s) => s.block === only) ? only : null;
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The sheet, not the typing box: a phone's keyboard would cover the chips, and most pins need no typing.
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const { list: found, more, hidden } = useMemo(() => picksFor(gameId, list, block, typed, spoilers), [gameId, list, block, typed, spoilers]);
  const setBlock = (b: string | null) => { setOnly(b); lastBlock.set(gameId, b); };

  return (
    <Overlay onClose={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="What’s here?" onClick={(e) => e.stopPropagation()}
        className="rise flex h-[70dvh] max-h-[36rem] w-full max-w-lg flex-col rounded-t-[2rem] bg-card shadow-soft outline-none sm:rounded-[2rem]">
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-3 px-5 pt-3">
          <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">What&apos;s here?</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="shrink-0 px-5 pt-3">
          {onNote && (
            <form className="mb-3" onSubmit={(e) => { e.preventDefault(); const words = cleanNote(note); if (words) onNote(words); }}>
              <label className="flex h-11 items-center gap-2 rounded-full bg-card-2 pl-3 pr-1 ring-1 ring-line focus-within:ring-2 focus-within:ring-signal">
                <StickyNote size={15} className="shrink-0 text-muted" aria-hidden="true" />
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} enterKeyHint="done" autoComplete="off" aria-label="Write a note" placeholder="Write a note: locked door"
                  className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm" />
                {cleanNote(note) && <button type="submit" className="btn-primary h-9 shrink-0 rounded-full px-3 text-sm font-bold">Pin it</button>}
              </label>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">Or pin something in the app</p>
            </form>
          )}
          <label className="flex h-10 items-center gap-2 rounded-full bg-card-2 px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-sky">
            <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} enterKeyHint="search" autoComplete="off" aria-label="Find something to pin"
              onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); onPick(found[0]); } }}
              placeholder={block ? `Find in ${list.find((s) => s.block === block)!.title}` : 'Find anything in the app'}
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm [&::-webkit-search-cancel-button]:hidden" />
          </label>
          {list.length > 1 && (
            <ScrollRow role="group" label="Look in" className="-mx-1 mt-2 flex gap-1.5 px-1 py-1 [contain:inline-size]">
              {list.map((s) => {
                const on = block === s.block;
                return (
                  <button key={s.block} type="button" aria-pressed={on} onClick={() => setBlock(on ? null : s.block)}
                    className={'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (on ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line hover:ring-ink')}>
                    <BlockIcon name={s.icon} size={14} aria-hidden="true" /> {s.title}
                  </button>
                );
              })}
            </ScrollRow>
          )}
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-3">
          {shelves === 'loading' && <div role="status" aria-label="Loading" className="flex flex-wrap gap-2">{[24, 32, 20, 28, 36, 24].map((w, i) => <span key={i} className="shimmer h-9 rounded-full" style={{ width: `${w * 4}px` }} />)}</div>}
          {shelves === 'failed' && <p role="status" className="text-sm text-muted">Couldn&apos;t load this game&apos;s things. Check your connection, then open this again.</p>}
          {Array.isArray(shelves) && !list.length && <p className="text-sm text-muted">There&apos;s nothing in this app to pin yet.</p>}
          {list.length > 0 && !block && !typed.trim() && <p className="text-sm text-muted">Pick a list above, or type a name.</p>}
          <div role="group" aria-label="Pin this" className="flex flex-wrap gap-2">
            {found.map((t) => (
              <button key={t.key} type="button" data-pick={t.key} onClick={() => onPick(t)}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-card py-1 pl-1.5 pr-3 text-left text-sm font-bold ring-1 ring-line hover:ring-ink">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-card-2 text-[10px] font-black" style={{ color: wordColor(`var(--${t.tint})`) }} aria-hidden="true"><ThingMark thing={t} size={13} /></span>
                <span className="min-w-0 truncate">{t.name}</span>
                {t.key.startsWith('block:') ? <span className="shrink-0 text-xs font-normal text-muted">the whole list</span> : !block && <span className="shrink-0 text-xs font-normal text-muted">{t.where}</span>}
              </button>
            ))}
          </div>
          {typed.trim() && !found.length && list.length > 0 && <p role="status" className="text-sm text-muted">Nothing called “{typed.trim()}”{block ? ' in this list' : ''}.{block && <> <button type="button" onClick={() => setBlock(null)} className="font-bold text-ink underline underline-offset-2">Look everywhere</button></>}</p>}
          {more > 0 && <p className="mt-3 text-sm text-muted">And {more} more: type a few letters.</p>}
          {hidden > 0 && <p className="mt-3 text-sm text-muted">{hidden === 1 ? 'One spoiler is' : `${hidden} spoilers are`} left out. Turn on spoilers on their Page to pin {hidden === 1 ? 'it' : 'them'}.</p>}
        </div>
      </div>
    </Overlay>
  );
}
