'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import type { Block, Entry, Page } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { Overlay } from '@/components/Overlay';
import { spoilersOn } from '@/components/usePlayerPrefs';
import { onRoute } from '@/lib/app-search';
import { haveKey, partyMarks, withNames } from '@/lib/my-play';
import { rankNames } from '@/lib/search';
import { goWith, likely } from '@/lib/together';
import { initials } from './entries';
import { loadFinds, useFinds } from './find-data';
import { usePairing, usePlay } from './MyPlay';
import type { Half } from './put-together';
import { symbolFor } from './symbols';

// "Use with…": what an entry can be put with (docs/blocks/my-play.md, Build 78a). What it's with now is at the top, to take apart; then
// each of the Planner's other Blocks, the likely ones first. A tap puts them together, another takes them apart. It reads the list the
// Home button's search already loads, asked for the first time either is opened.

/** How many of a Block show before "Show all": enough for a party, few enough to open at once. */
const FEW = 24;

interface Choice extends Half { tint: string; entry?: Entry; from?: Block; note?: string }
interface Group { id: string; title: string; choices: Choice[] }

export default function UseWith({ block, entry, onClose }: { block: Pick<Block, 'id' | 'type' | 'fields' | 'look'>; entry: Entry; onClose: () => void }) {
  const play = usePlay()!, { gameId, places, route, routes, index, ticks } = play;
  const finds = useFinds(gameId), m = play.of(block, entry);
  const pair = usePairing(play, block.id, entry);
  const [query, setQuery] = useState(''), [whole, setWhole] = useState<string[]>([]), [said, setSaid] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => loadFinds(gameId), [gameId]);
  // The keyboard comes up only when asked for: on a phone it would cover half the list. The menu this came from gives focus back to its
  // row first, so this waits for it.
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => (matchMedia('(hover: hover)').matches ? search.current : box.current)?.focus({ preventScroll: true }), 50);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    document.addEventListener('keydown', key, true);
    return () => { clearTimeout(t); document.removeEventListener('keydown', key, true); if (was?.isConnected) was.focus({ preventScroll: true }); };
  }, []);

  // The order is set as the list arrives and then holds, so nothing moves under a finger as things are put together.
  const [start] = useState(() => ({ ties: m?.ties ?? [], who: m?.who ?? [], places, index, ticks }));
  const groups = useMemo<Group[]>(() => {
    const pages: Page[] = Array.isArray(finds) ? finds : [], spoilers = spoilersOn(gameId), other = goWith(start.places, block.id);
    const now: Choice[] = [], rest: Group[] = [];
    const isNow = (key: string, b: string, name: string) => start.ties.some((t) => t.key === key) || (start.who.includes(name) && start.places.some((p) => p.roster === b));
    for (const p of pages) for (const b of p.blocks) {
      const mine = b.id === block.id, choices: (Choice & { party: boolean; have: boolean; here: boolean })[] = [];
      for (const e of mine ? [] : b.entries) {
        const key = `${b.id}.${e.id}`, choice: Choice = { key, name: e.name, block: b.id, categories: e.categories, tint: p.tint, entry: e, from: b };
        if (isNow(key, b.id, e.name)) { now.push(choice); continue; }
        if (!other.includes(b.id) || e.header || (e.spoiler && !spoilers)) continue;
        const party = partyMarks(start.index, key, route, routes).party.length > 0, tick = haveKey(b, e.id), have = Boolean(tick && start.ticks.has(tick)), here = onRoute(e, route);
        choices.push({ ...choice, party, have, here, note: !here ? 'On another route' : party ? 'In your party' : have ? 'You have it' : undefined });
      }
      if (choices.length) rest.push({ id: b.id, title: b.title, choices: choices.sort(likely) });
    }
    // What it's with is known before the list is, and may not be in it (a spoiler's cover, a Block that's gone).
    for (const t of start.ties) if (!now.some((c) => c.key === t.key)) now.push({ ...t, block: t.key.split('.')[0], categories: {}, tint: 'slate' });
    rest.sort((x, y) => other.indexOf(x.id) - other.indexOf(y.id));
    return [...(now.length ? [{ id: '', title: 'Together now', choices: now }] : []), ...rest];
  }, [finds, gameId, block.id, route, routes, start]);

  const isOn = (c: Choice) => Boolean(m && (m.ties.some((t) => t.key === c.key) || (m.who.includes(c.name) && places.some((p) => p.roster === c.block))));
  const q = query.trim();
  const shown = groups.map((g) => ({ ...g, all: g.choices.length, choices: q ? rankNames(g.choices, q, (c) => c.name).slice(0, FEW) : whole.includes(g.id) || !g.id ? g.choices : g.choices.slice(0, FEW) })).filter((g) => g.choices.length);
  const flip = (c: Choice) => { setSaid(null); void pair(c, !isOn(c)).then(setSaid); };
  const names = m ? withNames(m) : [];
  return (
    <Overlay onClose={onClose}>
      <div ref={box} tabIndex={-1} data-use-with role="dialog" aria-modal="true" aria-label={`Use ${entry.name} with`} onClick={(e) => e.stopPropagation()}
        className="rise flex h-[80dvh] w-full flex-col rounded-t-[2rem] bg-card shadow-soft outline-none sm:h-[70dvh] sm:max-w-md sm:rounded-[2rem]">
        <div className="flex shrink-0 items-center gap-3 px-5 pb-2 pt-4">
          <h2 className="min-w-0 flex-1 truncate font-display text-xl leading-tight">Use {entry.name} with…</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="tap relative grid size-9 shrink-0 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <label className="mx-5 mb-2 flex h-11 shrink-0 items-center gap-2 rounded-full bg-card-2 px-4 ring-1 ring-line focus-within:ring-ink">
          <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
          <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" aria-label="Search by name" autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base outline-none" />
        </label>
        <p role="status" className={said ? 'mx-5 mb-2 shrink-0 text-sm font-bold text-berry' : 'sr-only'}>{said ?? (names.length ? `With ${names.join(', ')}` : '')}</p>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {shown.map((g) => (
            <section key={g.id} aria-label={g.title} className="mb-3">
              <h3 className="px-2 pb-1 text-xs font-bold text-muted">{g.title}</h3>
              <ul className="grid">
                {g.choices.map((c) => <li key={c.key}><Row c={c} on={isOn(c)} onFlip={() => flip(c)} /></li>)}
              </ul>
              {!q && g.all > g.choices.length && (
                <button type="button" onClick={() => setWhole([...whole, g.id])} className="mt-1 min-h-11 w-full rounded-xl px-2 text-left text-sm font-bold underline underline-offset-2 hover:bg-card-2">Show all {g.all}</button>
              )}
            </section>
          ))}
          {finds === 'loading' && (
            <div role="status" aria-label="Loading" className="grid gap-1 px-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="shimmer h-12 rounded-xl" />)}</div>
          )}
          {finds === 'failed' && (
            <p className="px-2 py-4 text-sm text-muted">Couldn’t load the list. <button type="button" onClick={() => loadFinds(gameId)} className="font-bold text-ink underline underline-offset-2">Try again</button></p>
          )}
          {Array.isArray(finds) && !shown.length && <p className="px-2 py-4 text-sm text-muted">{q ? `Nothing called “${q}” goes with it.` : 'Nothing goes with it yet.'}</p>}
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
