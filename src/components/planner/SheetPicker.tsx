'use client';

import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { rankNames } from '@/lib/search';
import { MAX_ROWS, type SheetSource } from '@/lib/player-sheets';
import { EntryMark, Pop } from './SheetParts';

/** Drawn at first; typing or a filter gets to the rest, or "Show all". */
const FIRST = 60;

/**
 * Picking a sheet's rows: the Planner's own picker (docs/blocks/planner.md), pieces to tap in and out, A to Z, with the Block's tags as
 * filters. With a filter or a search on, everything it leaves can go in at once ("Add these 12").
 */
export function SheetPicker({ src, picked, spoilers, onShowSpoilers, onToggle, onAdd, onClose }: {
  src: SheetSource; picked: Set<string>; spoilers: boolean; onShowSpoilers: () => void; onToggle: (card: string) => void; onAdd: (cards: string[]) => void; onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [all, setAll] = useState(false);
  // The tags worth narrowing by: a handful of values, each on more than one entry.
  const tags = useMemo(() => src.columns.flatMap((c, at) => {
    if (c.kind !== 'values' || c.spoiler) return [];
    const n = new Map<string, number>();
    for (const r of src.rows) for (const v of (r.v[at] as string[] | null) ?? []) n.set(v, (n.get(v) ?? 0) + 1);
    const values = [...n].filter(([, k]) => k > 1).map(([v]) => v);
    return values.length > 1 && values.length <= 60 ? [{ key: c.key, label: c.label, at, values: c.order ? c.order.filter((v) => n.has(v)) : values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) }] : [];
  }).slice(0, 4), [src]);
  const seen = spoilers ? src.rows : src.rows.filter((r) => !r.x || picked.has(r.c));
  const on = tags.filter((t) => filters[t.key]);
  const narrowed = seen.filter((r) => on.every((t) => (r.v[t.at] as string[] | null)?.includes(filters[t.key])));
  const q = typed.trim();
  const found = q ? rankNames(narrowed, q, (r) => r.n) : [...narrowed].sort((a, b) => a.n.localeCompare(b.n));
  const shown = all ? found : found.slice(0, FIRST), full = picked.size >= MAX_ROWS;
  const left = found.filter((r) => !picked.has(r.c)), hidden = src.rows.length - seen.length;
  const reset = () => { setFilters({}); setTyped(''); };
  return (
    <Pop tall title={`Pick ${src.title}`} onClose={onClose} foot={
      <>
        <span role="status" className="min-w-0 flex-1 text-sm text-muted"><b className="text-ink">{picked.size}</b> picked{full ? `: a sheet holds ${MAX_ROWS} at most` : ''}</span>
        <button type="button" onClick={onClose} className="btn-primary h-11 rounded-full px-6 text-sm font-bold">Done</button>
      </>
    }>
      <div className="sticky -top-2 z-10 -mx-5 grid gap-2 bg-card px-5 pb-2 pt-1">
        <label className="flex h-11 items-center gap-2 rounded-full bg-card-2 px-3.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-sky">
          <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} enterKeyHint="search" autoComplete="off" aria-label={`Search ${src.title}`} placeholder={`Search ${src.title}`}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm [&::-webkit-search-cancel-button]:hidden" />
        </label>
        {tags.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {tags.map((t) => (
              <select key={t.key} value={filters[t.key] ?? ''} onChange={(e) => setFilters({ ...filters, [t.key]: e.target.value })} aria-label={`Filter by ${t.label}`}
                className={'h-9 min-w-0 rounded-full px-3 text-sm font-bold ring-1 hover:ring-ink ' + (filters[t.key] ? 'bg-signal text-ink ring-ink' : 'bg-card ring-line')}>
                <option value="">{t.label}</option>
                {t.values.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            ))}
          </div>
        )}
      </div>
      {(q || on.length > 0) && found.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 text-sm text-muted">
          <span>{found.length} fit</span>
          {left.length > 0 && !full && <button type="button" onClick={() => onAdd(left.map((r) => r.c))} className="font-bold text-ink underline underline-offset-2">Add {left.length === 1 ? 'it' : `these ${left.length}`}</button>}
          <button type="button" onClick={reset} className="font-bold underline underline-offset-2">Show everything</button>
        </p>
      )}
      {!found.length && <p role="status" className="py-4 text-sm text-muted">Nothing fits{q && <> “{q}”</>}. <button type="button" onClick={reset} className="font-bold underline underline-offset-2">Show everything</button></p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-x-1 gap-y-2.5">
        {shown.map((r) => {
          const is = picked.has(r.c);
          return (
            <li key={r.c}>
              <button type="button" onClick={() => onToggle(r.c)} aria-pressed={is} disabled={!is && full} className="group grid w-full justify-items-center gap-0.5 rounded-xl p-1 text-center disabled:opacity-40">
                {/* Yellow marks the player's own choice. */}
                <span className={'relative rounded-xl p-0.5 ' + (is ? 'bg-signal' : 'group-hover:bg-card-2')}>
                  <EntryMark e={r} tint={src.tint} size={48} />
                  {is && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-white"><Check size={12} strokeWidth={3} aria-hidden="true" /></span>}
                </span>
                <span className="line-clamp-2 break-words text-xs font-bold leading-tight">{r.n}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < found.length && <button type="button" onClick={() => setAll(true)} className="mt-3 h-11 w-full rounded-full text-sm font-bold ring-1 ring-line hover:ring-ink">Show all {found.length}</button>}
      {hidden > 0 && <p className="mt-3 text-sm text-muted">{hidden} hidden as spoilers. <button type="button" onClick={onShowSpoilers} className="font-bold underline underline-offset-2">Show them</button></p>}
    </Pop>
  );
}
