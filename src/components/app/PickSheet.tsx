'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import type { Block, Entry } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { Overlay } from '@/components/Overlay';
import { rankNames } from '@/lib/search';
import { initials } from './entries';
import type { Half } from './put-together';
import { symbolFor } from './symbols';

// Picking what goes with an entry (docs/blocks/my-play.md): one sheet for "Use with…" anywhere in the app and for an empty place on the
// Planner. A search, then lists with the likely ones first; a tap puts one with it, another takes it away.

/** How many of a list show before "Show all": enough for a party, few enough to open at once. */
const FEW = 24;

export interface Choice extends Half { tint: string; entry?: Entry; from?: Pick<Block, 'symbols' | 'filters'>; note?: string }
/** `id` '': what it's with now, always shown whole. */
export interface Group { id: string; title: string; choices: Choice[] }

export function PickSheet({ title, label, groups, isOn, onFlip, said, status, state, none = 'Nothing goes with it yet.', foot, onRetry, onClose }: {
  title: string; label: string; groups: Group[]; isOn: (c: Choice) => boolean; onFlip: (c: Choice) => void;
  /** Why the last tap couldn't be kept; and, for a screen reader, what it's with now. */
  said: string | null; status: string;
  state?: 'loading' | 'failed'; none?: string; foot?: React.ReactNode; onRetry?: () => void; onClose: () => void;
}) {
  const [query, setQuery] = useState(''), [whole, setWhole] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  // The keyboard comes up only when asked for: on a phone it would cover half the list. The menu this came from gives focus back to its
  // row first, so this waits for it.
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => (matchMedia('(hover: hover)').matches ? search.current : box.current)?.focus({ preventScroll: true }), 50);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    document.addEventListener('keydown', key, true);
    return () => { clearTimeout(t); document.removeEventListener('keydown', key, true); if (was?.isConnected) was.focus({ preventScroll: true }); };
  }, []);
  const q = query.trim();
  const shown = groups.map((g) => ({ ...g, all: g.choices.length, choices: q ? rankNames(g.choices, q, (c) => c.name).slice(0, FEW) : whole.includes(g.id) || !g.id ? g.choices : g.choices.slice(0, FEW) })).filter((g) => g.choices.length);
  return (
    <Overlay onClose={onClose}>
      <div ref={box} tabIndex={-1} data-use-with role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className="rise flex h-[80dvh] w-full flex-col rounded-t-[2rem] bg-card shadow-soft outline-none sm:h-[70dvh] sm:max-w-md sm:rounded-[2rem]">
        <div className="flex shrink-0 items-center gap-3 px-5 pb-2 pt-4">
          <h2 className="min-w-0 flex-1 truncate font-display text-xl leading-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap relative grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <label className="mx-5 mb-2 flex h-11 shrink-0 items-center gap-2 rounded-full bg-card-2 px-4 ring-1 ring-line focus-within:ring-ink">
          <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
          <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" aria-label="Search by name" autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base outline-none" />
        </label>
        <p role="status" className={said ? 'mx-5 mb-2 shrink-0 text-sm font-bold text-berry' : 'sr-only'}>{said ?? status}</p>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {shown.map((g) => (
            <section key={g.id} aria-label={g.title} className="mb-3">
              <h3 className="px-2 pb-1 text-xs font-bold text-muted">{g.title}</h3>
              <ul className="grid">
                {g.choices.map((c) => <li key={c.key}><Row c={c} on={isOn(c)} onFlip={() => onFlip(c)} /></li>)}
              </ul>
              {!q && g.all > g.choices.length && (
                <button type="button" onClick={() => setWhole([...whole, g.id])} className="mt-1 min-h-11 w-full rounded-xl px-2 text-left text-sm font-bold underline underline-offset-2 hover:bg-card-2">Show all {g.all}</button>
              )}
            </section>
          ))}
          {state === 'loading' && (
            <div role="status" aria-label="Loading" className="grid gap-1 px-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="shimmer h-12 rounded-xl" />)}</div>
          )}
          {state === 'failed' && (
            <p className="px-2 py-4 text-sm text-muted">Couldn’t load the list. <button type="button" onClick={onRetry} className="font-bold text-ink underline underline-offset-2">Try again</button></p>
          )}
          {!state && !shown.length && <p className="px-2 py-4 text-sm text-muted">{q ? `Nothing called “${q}” goes with it.` : none}</p>}
          {foot}
        </div>
      </div>
    </Overlay>
  );
}

function Row({ c, on, onFlip }: { c: Choice; on: boolean; onFlip: () => void }) {
  const e = c.entry, symbol = e && c.from ? symbolFor(e, c.from) : undefined;
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onFlip} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-card-2">
      <EntryPiece size={38} color={`var(--${c.tint})`} image={e?.icon} frame={e?.iconFrame}>{e?.icon ? null : symbol ? <BlockIcon name={symbol} size={9} strokeWidth={2.4} /> : initials(c.name)}</EntryPiece>
      <span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-bold">{c.name}</span>{c.note && <span className="block text-xs text-muted">{c.note}</span>}</span>
      <span aria-hidden="true" className={'grid size-7 shrink-0 place-items-center rounded-full ' + (on ? 'bg-ink text-white' : 'text-muted ring-1 ring-line')}>{on ? <Check size={15} strokeWidth={3} /> : <Plus size={15} />}</span>
    </button>
  );
}
