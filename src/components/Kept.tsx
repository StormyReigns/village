'use client';

import { createContext, useContext } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { missOf, type KeptFilter } from '@/lib/kept';
import type { Route } from '@/data/pages';

// The two things every remembered filter shows (CLAUDE.md, "Remembered filters"; the rules are in src/lib/kept.ts):
// a chip while it's on, one tap to clear it, and a line pointing past it when it leaves something out.

const LOOK = 'inline-flex h-8 min-w-0 max-w-full shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--signal)_25%,var(--card))] text-sm font-bold text-ink ring-1 ring-signal ';

/**
 * "Flame Lord: Cai ×". The whole chip clears the filter; with a `picker` (a select laid over its words), the words
 * change the choice and the × clears it.
 */
export function KeptChip({ label, onClear, picker }: { label: string; onClear: () => void; picker?: React.ReactNode }) {
  if (!picker) return (
    <button type="button" data-kept data-capture-hide onClick={onClear} aria-label={`Clear ${label}`} className={LOOK + 'tap gap-1.5 pl-3 pr-2 hover:ring-ink'}>
      <span className="truncate">{label}</span><X size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
    </button>
  );
  return (
    <span data-kept className={LOOK + 'focus-within:ring-2 focus-within:ring-sky'}>
      <span className="relative inline-flex h-full min-w-0 items-center gap-1 pl-3 pr-1">
        <span className="truncate">{label}</span><ChevronDown size={14} className="shrink-0" aria-hidden="true" />
        {picker}
      </span>
      <button type="button" data-capture-hide onClick={onClear} aria-label={`Clear ${label}`} className="tap grid h-full w-8 shrink-0 place-items-center rounded-full hover:bg-signal/40">
        <X size={15} strokeWidth={2.5} aria-hidden="true" />
      </button>
    </span>
  );
}

/** The chips of the filters that are on; nothing at the default. */
export function KeptChips<T>({ filters, className = '' }: { filters: KeptFilter<T>[]; className?: string }) {
  if (!filters.length) return null;
  return <div className={'flex flex-wrap gap-1.5 ' + className}>{filters.map((f) => <KeptChip key={f.id} label={f.label} onClear={f.clear} />)}</div>;
}

/**
 * "Also on 2 other routes: Maria and Sha Lan · Show all". `out` is what the filters left out of this list or search.
 * `nothing` is what was searched for when nothing at all was found inside the filter, so the line says that first.
 */
export function KeptMiss<T extends { name: string }>({ out, filters, secret, nothing, action = 'Show all', className = 'mt-3' }: {
  out: T[]; filters: KeptFilter<T>[]; secret?: (x: T) => boolean; nothing?: string; action?: string; className?: string;
}) {
  const miss = missOf(out, filters, secret);
  if (!miss) return null;
  return (
    <div data-kept-miss role="status" className={'flex items-center gap-3 rounded-2xl bg-[color-mix(in_srgb,var(--signal)_15%,var(--card))] px-3 py-2 text-sm text-ink ring-1 ring-signal ' + className}>
      <span className="min-w-0 flex-1 leading-snug">
        {nothing !== undefined && <span className="block font-bold">{nothing ? `Nothing for “${nothing}” with ${filters.map((f) => f.label).join(' and ')}.` : `Nothing here with ${filters.map((f) => f.label).join(' and ')}.`}</span>}
        {miss.line}
      </span>
      <button type="button" data-capture-hide onClick={miss.clear} className="tap btn-primary shrink-0 rounded-full px-3 py-1.5 font-bold">{action}</button>
    </div>
  );
}

/** The route picked in this game, for cards that leave out what's on other routes. Null at All and in previews. */
const RouteKept = createContext<KeptFilter<{ routes?: Route[] }> | null>(null);
export const RouteKeptProvider = RouteKept.Provider;
export const useRouteKept = () => useContext(RouteKept);
