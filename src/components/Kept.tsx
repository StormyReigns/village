'use client';

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { missOf, pinOf, type KeptFilter } from '@/lib/kept';
import { ScrollRow } from './ScrollRow';
import type { Route } from '@/data/pages';

// The two things every remembered filter shows (CLAUDE.md, "Remembered filters"; the rules are in src/lib/kept.ts):
// a chip while it's on, one tap to clear it, and a line pointing past it when it leaves something out.

// On a phone a chip that has scrolled off the top is said again in what's pinned there (Build 71; Matt: "I would have a route
// selected and not realize it"). Every chip on a Page does this by itself: it tells the Page when it has gone (KeptPinsProvider).

/** A chip that has scrolled off the top. `block`: the Block it's in; none for the whole Page's (the route). */
interface Pin { label: string; short?: string; block?: string; clear: () => void }
const NO_PINS: Pin[] = [];
function makePins() {
  const on = new Map<HTMLElement, Pin>(), hears = new Set<() => void>();
  let list = NO_PINS;
  return {
    read: () => list,
    hear: (cb: () => void) => { hears.add(cb); return () => { hears.delete(cb); }; },
    set: (who: HTMLElement, pin: Pin | null) => {
      if (pin) on.set(who, pin); else if (!on.delete(who)) return;
      // In the order they're in on the Page.
      list = [...on].sort(([a], [b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).map(([, p]) => p);
      hears.forEach((cb) => cb());
    },
  };
}
const Pins = createContext<ReturnType<typeof makePins> | null>(null);
export function KeptPinsProvider({ children }: { children: React.ReactNode }) {
  const [pins] = useState(makePins);
  return <Pins.Provider value={pins}>{children}</Pins.Provider>;
}

/** Tells the Page when `el`, where a filter is named, has gone off the top. Watched by the browser, so scrolling costs nothing. */
function usePin(el: RefObject<HTMLElement | null>, { label, short, clear }: { label: string; short?: string; clear: () => void }) {
  const pins = useContext(Pins), latest = useRef(clear);
  useEffect(() => { latest.current = clear; });
  useEffect(() => {
    const at = el.current;
    // On the Page itself only: a card open over it has its own chips.
    if (!pins || !at?.closest('.page-field')) return;
    const block = at.closest('.app-block')?.id;
    // Gone is under the header, and for one inside a Block, under the row pinned there too.
    const line = (document.querySelector<HTMLElement>('.top-bar')?.offsetHeight ?? 0) + (block ? document.querySelector<HTMLElement>('[data-block-chips]')?.offsetHeight ?? 0 : 0);
    const io = new IntersectionObserver((seen) => {
      const e = seen.at(-1)!, gone = !e.isIntersecting && at.getClientRects().length > 0 && e.boundingClientRect.bottom <= line + 1;
      pins.set(at, gone ? { label, short, block, clear: () => latest.current() } : null);
    }, { rootMargin: `-${line}px 0px 0px 0px` });
    io.observe(at);
    return () => { io.disconnect(); pins.set(at, null); };
  }, [pins, el, label, short]);
}

/** The filters that are on and have scrolled away. `at`: the Block in view (another Block's own are left out). */
export const useKeptGone = (at?: string) => {
  const pins = useContext(Pins), all = useSyncExternalStore(pins?.hear ?? (() => () => {}), pins?.read ?? (() => NO_PINS), () => NO_PINS);
  return all.filter((p) => !p.block || !at || p.block === at);
};
const PIN = 'tap inline-flex h-8 min-w-0 shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--signal)_25%,var(--card))] pl-2.5 pr-1.5 text-sm font-bold text-ink ring-1 ring-signal ';

/** In a phone's pinned row of Blocks: one short chip for what's `on` and scrolled away, "Cai ×". */
export function KeptPin({ on }: { on: ReturnType<typeof useKeptGone> }) {
  const pin = pinOf(on);
  if (!pin) return null;
  return (
    <button type="button" data-kept-pin onClick={() => on.forEach((p) => p.clear())} aria-label={`Clear ${pin.says}`} className={PIN + 'max-w-28 sm:hidden'}>
      <span className="truncate">{pin.words}</span><X size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
    </button>
  );
}

/** On a phone's Page with one Block, which pins nothing: a slim row under the header while a filter that's on is scrolled away. It
 *  takes no room in the Page (its margin gives its height back), so nothing moves as it comes and goes. */
export function KeptStrip() {
  const on = useKeptGone();
  return (
    <div data-kept-strip data-capture-hide className={'surface kept-strip sticky z-[calc(var(--z-sticky)-2)] -mx-4 items-center px-5 sm:hidden ' + (on.length ? 'flex' : 'hidden')}>
      {on.length > 0 && (
        <ScrollRow label="Filters that are on" progress={false} className="flex items-center gap-1.5 px-0.5 py-1">
          {on.map((p) => (
            <button key={p.label} type="button" data-kept-pin onClick={p.clear} aria-label={`Clear ${p.label}`} className={PIN}>
              <span className="whitespace-nowrap">{p.label}</span><X size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
            </button>
          ))}
        </ScrollRow>
      )}
    </div>
  );
}

const LOOK = 'inline-flex h-8 min-w-0 max-w-full shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--signal)_25%,var(--card))] text-sm font-bold text-ink ring-1 ring-signal ';

/**
 * "Flame Lord: Cai ×". The whole chip clears the filter; with a `picker` (a select laid over its words), the words
 * change the choice and the × clears it.
 */
export function KeptChip({ label, short, onClear, picker }: { label: string; short?: string; onClear: () => void; picker?: React.ReactNode }) {
  const at = useRef<HTMLElement>(null);
  usePin(at, { label, short, clear: onClear });
  if (!picker) return (
    <button ref={at as RefObject<HTMLButtonElement>} type="button" data-kept data-capture-hide onClick={onClear} aria-label={`Clear ${label}`} className={LOOK + 'tap gap-1.5 pl-3 pr-2 hover:ring-ink'}>
      <span className="truncate">{label}</span><X size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
    </button>
  );
  return (
    <span ref={at} data-kept className={LOOK + 'focus-within:ring-2 focus-within:ring-sky'}>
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

/** Where a filter is named by something else (a chip that's pressed): only says so once that has scrolled away. */
function KeptSpot({ filter }: { filter: { label: string; short?: string; clear: () => void } }) {
  const at = useRef<HTMLSpanElement>(null);
  usePin(at, filter);
  return <span ref={at} aria-hidden="true" className="absolute size-px" />;
}

/** The chips of the filters that are on; nothing at the default. `said`: something right here names them already. */
export function KeptChips<T>({ filters, said = false, className = '' }: { filters: KeptFilter<T>[]; said?: boolean; className?: string }) {
  if (!filters.length) return null;
  if (said) return <>{filters.map((f) => <KeptSpot key={f.id} filter={f} />)}</>;
  return <div className={'flex flex-wrap gap-1.5 ' + className}>{filters.map((f) => <KeptChip key={f.id} label={f.label} short={f.short} onClear={f.clear} />)}</div>;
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
