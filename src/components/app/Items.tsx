'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, List, MapPin, Search, SlidersHorizontal, Table2, X } from 'lucide-react';
import type { Block, Entry, FieldDef, StatDef } from '@/data/pages';
import { Piece } from '@/components/Piece';
import { ScrollRow } from '@/components/ScrollRow';
import { BlockIcon } from '@/components/Icon';
import { Tip } from '@/components/Tip';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip } from '@/components/ViewSelect';
import { RichText } from './TextLinks';
import { SourceBadge, SourceLines, SymbolBadge, SymbolPill, sourceFieldOf, symbolFieldOf, useGameSymbols } from '@/components/GameSymbol';
import { wordColor } from '@/lib/skins';
import { closest, rank as rankSearch } from '@/lib/search';
import { byStat, heatFill, statAbbr, statFacts } from '@/lib/stats';
import { allStatDefs, isCategory, listItems, shownFields, valueOf } from '@/lib/fields';
import { defaultViewOf } from '@/lib/block-views';
import { bestValue, categoryView, differs, foldSmall, groupOrder, heatAmong, isMeasure, ownWords, parseSpan, rowColumns, saidByAll } from '@/lib/items';
import { isRank, metalKey, rankStep } from '@/lib/rank-colors';
import { frameStyle } from '@/lib/framing';
import { sourceLine, symbolIds, type GameSymbol, type SourceKind } from '@/lib/symbol-library';
import { symbolFor } from './symbols';
import { entryText, initials, textIn, useOpenEntry, useTicks } from './entries';
import { HiddenNote, OpenPanel, RouteMiss, searchOut, useBlockSearch, useOpenBlockSearch, useVisible, type BlockContext } from './blockParts';
import { StatTable, statSort } from './StatTable';
import { itemKind } from '@/lib/item-kinds';
import { ItemGlyph } from './ItemGlyph';
import { QuickFields, TagPick } from './CharacterCard';
import { KeptChips, KeptMiss } from '@/components/Kept';
import type { KeptFilter } from '@/lib/kept';
import { Overlay } from '@/components/Overlay';
import { hasTag, tagText, type Picked } from '@/lib/tags';

// The Items Block (docs/blocks/items.md, the 2026-12-13 redesign). Players open it between fights to decide what
// to buy, what to go after and who to equip, mostly on a phone. Items sit in sections by their type (the Block's
// first tag), each shown one of two ways: **detailed** (the type has numbers: a compact list with the headline
// numbers heat-colored within the type, rows that open in place, Compare and a Table) or **simple** (no numbers: a
// grid of icon and name with A to Z letters). A slim chip row jumps between sections. Each section of 20 or more
// has its own search, sort and filter in its header, and only the section in view shows them; its header sticks
// under the chips, shrinks to one line, and gives way to the next section's.

/** The device-wide mark for having an item ("Got it"), shared with its full view. */
export const gotKey = (block: Pick<Block, 'id'>, e: Pick<Entry, 'id'>) => `got:${block.id}.${e.id}`;

/** "Who can use it" (ITEM_FIELDS): names, linked to another Block when Set up points it there. */
const WHO = 'Who can use it';
/** The chip row's height; section headers stick under it. */
const CHIPS_H = '3.25rem';

interface Filters { sym: string[]; src: string[]; who: string }
const NO_FILTERS: Filters = { sym: [], src: [], who: '' };
const NO_KINDS: SourceKind[] = [];
/** Where a number column shows (rowColumns): every screen, from a tablet up, or on a computer. */
const ROOM = { 0: '', 1: 'hidden sm:block', 2: 'hidden md:block' } as const;
const filtersOn = (f: Filters) => f.sym.length + f.src.length + (f.who ? 1 : 0);

/** What every section shares, worked out once for the Block. */
interface Shared {
  block: Block; gameId: string; color: string; route: BlockContext['route']; routes: BlockContext['routes'];
  defs: StatDef[]; rankKey?: string; catKey?: string;
  set: GameSymbol[]; symField?: FieldDef; kinds: SourceKind[]; srcField?: FieldDef; whoField?: FieldDef;
  ticks: Set<string>; openRow: string | null; cmp: string[];
  /** Every item the player can see, for heat across the whole Block. */
  all: Entry[];
  onRow: (id: string) => void; onCompare: (id: string) => void; onOpen: (e: Entry) => void; onSearch: (section: string) => void;
}

export function Items({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown, out, spoilers } = useVisible(block, ctx);
  const fields = useMemo(() => shownFields(block), [block]);
  const defs = useMemo(() => allStatDefs(block), [block]);
  const set = useGameSymbols(ctx.gameId);
  const symField = symbolFieldOf(fields);
  const srcField = sourceFieldOf(fields);
  const kinds = srcField?.sources ?? NO_KINDS;
  const whoField = fields.find((f) => f.key === WHO && f.kind !== 'longtext');
  const color = `var(--${ctx.tint})`;
  const { open, set: openEntry } = useOpenEntry();
  // A tag tapped on a card or an open row ("Trend: Cute"): only the items with it, in every section.
  const [pick, setPick] = useViewSetting<Picked | null>(`${ctx.gameId}:${block.id}:tag`, null);
  const [ticks] = useTicks(ctx.gameId);

  // A letter rank (E to S) on the items: weapons. Sections read weakest first, like the game's shop.
  const rankKey = useMemo(() => fields.find((f) => isCategory(f) && !f.spoiler && /rank/i.test(f.key) && shown.some((e) => isRank(e.categories[f.key])))?.key, [fields, shown]);
  // The sections: the Block's first tag (its type), else the first tag with two or more values.
  const catField = useMemo(() => {
    const tags = fields.filter((f) => isCategory(f) && !f.many && !f.spoiler && new Set(shown.map((e) => e.categories[f.key]).filter(Boolean)).size > 1);
    return tags.find((t) => t.key === block.filters?.[0]) ?? tags.find((t) => t.key !== rankKey) ?? tags[0];
  }, [fields, shown, block.filters, rankKey]);
  const catKey = catField?.key;

  const sections = useMemo(() => {
    if (!catKey) return [{ name: block.title, items: shown, holds: undefined as string[] | undefined }];
    const values = groupOrder([...new Set(shown.map((e) => e.categories[catKey]).filter(Boolean))]);
    return foldSmall([...values, ''].map((v) => ({ name: v || 'Other', items: shown.filter((e) => (e.categories[catKey] ?? '') === v) })).filter((g) => g.items.length), catField?.choices?.map((c) => c.name));
  }, [shown, catKey, catField, block.title]);

  // The sections with the picked tag in them, and how many of each have it.
  const listed = useMemo(() => sections.map((s) => ({ ...s, n: pick ? s.items.filter((e) => hasTag(e, pick.key, pick.value)).length : s.items.length })).filter((s) => s.n), [sections, pick]);
  const found = listed.reduce((n, s) => n + s.n, 0);

  // Search: the Block header's box. A section's search icon opens it scoped to that section ("in Sword").
  const [query, setQuery] = useBlockSearch(`Search ${block.title.toLowerCase()}, places or who can use them`);
  const openSearch = useOpenBlockSearch();
  const [scope, setScope] = useState<string | null>(null);
  const searching = query.trim() !== '';
  // Clearing the words ends the scope too, so the Block's own search always looks everywhere.
  const [wasSearching, setWasSearching] = useState(false);
  if (searching !== wasSearching) { setWasSearching(searching); if (!searching) setScope(null); }
  const symbolNames = useCallback((e: Entry) => {
    const t = entryText(e, block, ctx.spoilers);
    const ids = symField ? symbolIds(valueOf(e, symField).text, set) : [];
    return ids.length ? { ...t, text: `${t.text} ${ids.map((id) => set.find((s) => s.id === id)?.name).join(' ')}` } : t;
  }, [symField, set, block, ctx.spoilers]);
  const results = useMemo(() => {
    if (!searching) return [];
    const pool = scope ? sections.find((s) => s.name === scope)?.items ?? shown : shown;
    return rankSearch(pick ? pool.filter((e) => hasTag(e, pick.key, pick.value)) : pool, query, symbolNames);
  }, [searching, scope, sections, shown, pick, query, symbolNames]);

  const outWith = pick ? out.filter((e) => hasTag(e, pick.key, pick.value)) : out;
  const missed = searchOut(outWith, query, block, ctx);
  // The picked tag as a filter that says what it leaves out of a search (CLAUDE.md, "Remembered filters").
  const kept: KeptFilter<Entry>[] = pick ? [{
    id: 'tag', label: `${fields.find((f) => f.key === pick.key)?.label ?? pick.key}: ${pick.value}`, passes: (e) => hasTag(e, pick.key, pick.value),
    where: () => `without ${pick.value}`, clear: () => setPick(null),
  }] : [];
  const unmatched = pick ? searchOut(shown.filter((e) => !hasTag(e, pick.key, pick.value)), query, block, ctx) : [];

  // One open row at a time, and any number of items in Compare (a view setting: gone when the player leaves). No cap
  // (Matt, 2026-12-15): Compare scrolls sideways, so more items are only more columns.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [cmp, setCmp] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const onRow = useCallback((id: string) => setOpenRow((o) => (o === id ? null : id)), []);
  const onCompare = useCallback((id: string) => setCmp((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])), []);
  const onOpen = useCallback((e: Entry) => openEntry(`${block.id}.${e.id}`), [openEntry, block.id]);
  const root = useRef<HTMLDivElement>(null);
  const onSearch = useCallback((section: string) => {
    setScope(section);
    openSearch?.();
    document.getElementById(block.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [openSearch, block.id]);

  // The list starts from its top once the card is closed: a card open over the page holds it still until then.
  const toTop = useRef(false);
  const showTag = useCallback((key: string, value: string) => {
    toTop.current = true;
    setPick({ key, value });
    setQuery('');
    setOpenRow(null);
    if (open) openEntry(null, 'replace');
  }, [setPick, setQuery, open, openEntry]);
  useEffect(() => {
    if (!toTop.current || open) return;
    toTop.current = false;
    root.current?.querySelector('[data-tag-pick]')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [pick, open]);

  const offsets = useOffsets(root);
  const names = listed.map((s) => s.name);
  const { current, stuck } = useCurrentSection(root, names, offsets.top);

  // Kept the same between renders unless something in it changes, so the section in view changing (scrolling)
  // redraws only the two headers involved, not every row (the phone check: frames dropped while flicking).
  const shared: Shared = useMemo(() => ({
    block, gameId: ctx.gameId, color, route: ctx.route, routes: ctx.routes, defs, rankKey, catKey, set, symField, kinds, srcField, whoField,
    ticks, openRow, cmp, all: shown, onRow, onCompare, onOpen, onSearch,
  }), [block, ctx.gameId, color, ctx.route, ctx.routes, defs, rankKey, catKey, set, symField, kinds, srcField, whoField, ticks, openRow, cmp, shown, onRow, onCompare, onOpen, onSearch]);
  // The current section's chip stays in view in its row.
  useEffect(() => {
    const chip = root.current?.querySelector<HTMLElement>('[data-chips] [aria-current="true"]');
    const row = chip?.parentElement;
    if (!chip || !row) return;
    if (chip.offsetLeft < row.scrollLeft || chip.offsetLeft + chip.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: chip.offsetLeft - 16, behavior: 'smooth' });
    }
  }, [current]);
  // Sections not drawn yet only have a guessed height, so a jump lands, lets them draw, and corrects itself
  // (a smooth scroll ended up short by the difference).
  const jumping = useRef(0);
  const jump = (name: string) => {
    // A new tap cancels the last jump's checks.
    const me = ++jumping.current;
    const go = (tries: number) => {
      if (me !== jumping.current) return;
      const el = root.current?.querySelector<HTMLElement>(`[data-section="${CSS.escape(name)}"]`);
      if (!el) return;
      const chips = root.current?.querySelector<HTMLElement>('[data-chips]')?.offsetHeight ?? 52;
      const off = el.getBoundingClientRect().top - offsets.top - chips + 1;
      if (Math.abs(off) > 2) window.scrollTo({ top: window.scrollY + off, behavior: 'instant' });
      // Keep checking while sections above are still drawing (a few frames), then stop.
      if (tries > 0) requestAnimationFrame(() => go(Math.abs(off) > 2 ? tries - 1 : Math.min(tries - 1, 2)));
    };
    go(20);
  };

  return (
    <TagPick.Provider value={showTag}>
    <div ref={root} className="items-block mt-2" style={{ '--items-top': `${offsets.top}px`, '--items-bottom': `${offsets.bottom}px` } as React.CSSProperties}>
      {pick && (
        <div data-tag-pick className="flex flex-wrap items-center gap-2 pb-1" style={{ scrollMarginTop: 'calc(var(--items-top) + 0.75rem)' }}>
          <KeptChips filters={kept} />
          <span role="status" className="text-sm text-muted">{found} of {shown.length}</span>
        </div>
      )}
      {/* The slim row of sections, pinned under the top bar: tap one to jump there. */}
      {listed.length > 1 && !searching && (
        <div data-chips className="sticky z-20 flex items-center bg-card" style={{ top: 'var(--items-top)', height: CHIPS_H }}>
        <ScrollRow as="nav" label={`Jump to a kind of ${block.title.toLowerCase()}`} className="flex min-w-0 items-center gap-1.5 px-0.5 py-1">
          {listed.map((s) => {
            const on = s.name === current;
            const sym = catKey && block.symbols?.[s.name];
            return (
              <button key={s.name} type="button" onClick={() => jump(s.name)} aria-current={on || undefined}
                className={'inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-bold ring-1 ' + (on ? 'text-white ring-transparent' : 'bg-card ring-line hover:ring-ink')}
                style={on ? { background: color } : undefined}>
                {sym && <BlockIcon name={sym} size={13} />}{s.name} <span className={on ? 'opacity-80' : 'text-muted'}>{s.n}</span>
              </button>
            );
          })}
        </ScrollRow>
        </div>
      )}

      {searching ? (
        <section aria-label="Search results" className="mt-2">
          <div className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <span className="font-bold">{results.length} found</span>
            {scope && <ResetChip label={`In ${scope}`} onReset={() => setScope(null)} />}
          </div>
          {missed.length > 0 && <div className="pb-2"><RouteMiss out={missed} ctx={ctx} nothing={results.length ? undefined : query} /></div>}
          {unmatched.length > 0 && <div className="pb-2"><KeptMiss out={unmatched} filters={kept} secret={(e) => Boolean(e.spoiler) && !ctx.spoilers} nothing={results.length || missed.length ? undefined : query.trim()} /></div>}
          {results.length ? (
            <ul className="grid">{results.map((e) => <DetailRow key={e.id} e={e} among={sectionOf(sections, e)} s={shared} cols={rowColumns(defs, results)} sort="" />)}</ul>
          ) : missed.length === 0 && unmatched.length === 0 && <Nothing block={block} query={query} shown={shown} onOpen={onOpen} />}
        </section>
      ) : listed.map((s) => (
        <Section key={s.name} name={s.name} items={s.items} pick={pick} holds={s.holds} s={shared} current={s.name === current} stuck={s.name === current && stuck}
          view={categoryView(s.items, defs, catField?.views?.[s.name])} />
      ))}

      {/* Compare: pinned to the bottom of the screen while the Block is in view. */}
      {cmp.length > 0 && (
        <div className="sticky z-20 mt-3 flex items-center gap-2 rounded-2xl bg-ink py-2 pl-4 pr-2 text-sm text-white shadow-lg" style={{ bottom: 'calc(var(--items-bottom) + 0.5rem)' }}>
          <span className="min-w-0 flex-1 truncate">Comparing {cmp.length} · {cmp.map((id) => shown.find((e) => e.id === id)?.name).filter(Boolean).join(', ')}</span>
          <button type="button" onClick={() => setCmp([])} className="rounded-full px-2 py-1 text-xs font-bold text-white/75 hover:text-white">Clear</button>
          <button type="button" onClick={() => setComparing(true)} disabled={cmp.length < 2} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50">
            Compare
          </button>
        </div>
      )}
      {comparing && <CompareSheet items={cmp.map((id) => shown.find((e) => e.id === id)).filter((e): e is Entry => Boolean(e))} s={shared} onClose={() => setComparing(false)}
        onRemove={(id) => { onCompare(id); if (cmp.length <= 2) setComparing(false); }} />}
      <HiddenNote out={outWith} spoilers={spoilers} ctx={ctx} searching={searching} />
      <OpenPanel block={block} list={searching ? results : listed.flatMap((s) => (pick ? s.items.filter((e) => hasTag(e, pick.key, pick.value)) : s.items))} ctx={ctx} />
    </div>
    </TagPick.Provider>
  );
}

const sectionOf = (sections: { items: Entry[] }[], e: Entry) => sections.find((s) => s.items.includes(e))?.items ?? [e];

/**
 * Where the pinned rows sit: under the app's top bar (its height changes with the skin and the screen), and above
 * the phone's bottom bar. Measured, then kept as CSS variables, so scrolling costs nothing.
 */
function useOffsets(root: React.RefObject<HTMLDivElement | null>) {
  const [o, setO] = useState({ top: 56, bottom: 0 });
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('.top-bar');
    // The phone's bottom bar (the computer's side list has the same name but isn't fixed).
    const nav = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Pages"]')].find((n) => getComputedStyle(n).position === 'fixed');
    const measure = () => {
      const top = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
      // The bottom bar is fixed (so it has no offsetParent): it counts while it's drawn.
      const bottom = nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0;
      setO((p) => (p.top === top && p.bottom === bottom ? p : { top, bottom }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (bar) ro.observe(bar);
    if (nav) ro.observe(nav);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [root]);
  return o;
}

/**
 * Which section is in view, and whether its header is pinned: a marker at each section's top, checked against a
 * line just under the chip row. An IntersectionObserver wakes it when a marker crosses the line, and a check once
 * scrolling settles catches jumps that skip past every marker. Nothing runs on each frame of a scroll.
 */
function useCurrentSection(root: React.RefObject<HTMLDivElement | null>, names: string[], top: number) {
  const [state, setState] = useState<{ current: string; stuck: boolean }>({ current: names[0] ?? '', stuck: false });
  const key = names.join('\n');
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const marks = [...el.querySelectorAll<HTMLElement>('[data-mark]')];
    const chips = el.querySelector<HTMLElement>('[data-chips]')?.offsetHeight ?? 0;
    const line = top + chips;
    const pick = () => {
      // The last section whose top has gone above the line (a handful of reads, only when woken).
      let current = marks[0]?.dataset.mark ?? '', stuck = false;
      // A few pixels of give, so a jump that lands a hair low still counts.
      for (const m of marks) if (m.getBoundingClientRect().top < line + 4) { current = m.dataset.mark!; stuck = true; }
      setState((p) => (p.current === current && p.stuck === stuck ? p : { current, stuck }));
    };
    const io = new IntersectionObserver(pick, { rootMargin: `-${Math.max(0, line)}px 0px 0px 0px` });
    marks.forEach((m) => io.observe(m));
    let settle = 0;
    const onScroll = () => { clearTimeout(settle); settle = window.setTimeout(pick, 120); };
    window.addEventListener('scroll', onScroll, { passive: true });
    pick();
    return () => { io.disconnect(); clearTimeout(settle); window.removeEventListener('scroll', onScroll); };
  }, [root, key, top]);
  return state;
}

/** The sort a section starts with: by rank where items have letter ranks (a shop's ladder), else A to Z. */
const defaultSort = (view: 'simple' | 'detailed', rankKey: string | undefined, items: Entry[]) =>
  (view === 'detailed' && rankKey && items.some((e) => isRank(e.categories[rankKey])) ? 'rank' : 'az');

function sortItems(items: Entry[], sort: string, s: Shared): Entry[] {
  const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
  const out = [...items];
  if (sort === 'za') return out.sort((a, b) => byName(b, a));
  const def = s.defs.find((d) => sort === statSort(d.key) || sort === statSort(d.key, true));
  if (def) return out.sort((a, b) => byStat(def, sort.endsWith(':worst'))(a, b) || byName(a, b));
  if (sort === 'rank' && s.rankKey) {
    const first = s.defs[0];
    const num = (e: Entry) => (first ? e.stats?.[first.key] ?? Infinity : 0);
    return out.sort((a, b) => rankStep(a.categories[s.rankKey!]) - rankStep(b.categories[s.rankKey!]) || num(a) - num(b) || byName(a, b));
  }
  return out.sort(byName);
}

const sortLabel = (sort: string, s: Shared) => {
  if (sort === 'rank') return 'Rank, E to S';
  if (sort === 'az') return 'A to Z';
  if (sort === 'za') return 'Z to A';
  const d = s.defs.find((x) => sort.startsWith(statSort(x.key)));
  if (!d) return 'a column';
  const worst = sort.endsWith(':worst');
  return (d.better === 'high') !== worst ? `Best ${d.label.toLowerCase()}` : `Lowest ${d.label.toLowerCase()}`;
};

/** The symbols, kinds of source and users on an item. */
const symbolsOf = (e: Entry, s: Shared) => (s.symField ? symbolIds(valueOf(e, s.symField).text, s.set).map((id) => s.set.find((x) => x.id === id)!) : []);
const kindsOf = (e: Entry, s: Shared) => {
  const text = s.srcField ? valueOf(e, s.srcField).text : undefined;
  return [...new Set((text ?? '').split('\n').map((l) => sourceLine(l, s.kinds).kind).filter((k): k is SourceKind => Boolean(k)))];
};
const whoOf = (e: Entry, s: Shared) => (s.whoField ? listItems(valueOf(e, s.whoField).text ?? '') : []);

/** One section: its header (pinned while it scrolls), then its items as rows, a table or a grid. */
const Section = memo(function Section({ name, items, pick, holds, s, current, stuck, view }: {
  name: string; items: Entry[]; /** Only the items with this tag are listed; numbers still compare with all of them. */ pick: Picked | null; holds?: string[]; s: Shared; current: boolean; stuck: boolean; view: 'simple' | 'detailed';
}) {
  const id = `${s.gameId}:${s.block.id}:${name}`;
  const initial = defaultSort(view, s.rankKey, items);
  const [sort, setSort, sortMeta] = useViewSetting<string>(`${id}:sort`, initial);
  const [filters, setFilters, filterMeta] = useViewSetting<Filters>(`${id}:filter`, NO_FILTERS);
  const [mode, setMode] = useViewSetting<'list' | 'table'>(`${id}:mode`, defaultViewOf(s.block) === 'table' ? 'table' : 'list');
  const [wide, setWide] = useState(false);
  const [sheet, setSheet] = useState(false);

  const filtered = useMemo(() => items.filter((e) => {
    if (pick && !hasTag(e, pick.key, pick.value)) return false;
    if (filters.sym.length && !symbolsOf(e, s).some((x) => filters.sym.includes(x.id))) return false;
    if (filters.src.length && !kindsOf(e, s).some((k) => filters.src.includes(k.name))) return false;
    if (filters.who && !whoOf(e, s).some((w) => w.name === filters.who)) return false;
    return true;
  }), [items, pick, filters, s]);
  const list = useMemo(() => sortItems(filtered, sort, s), [filtered, sort, s]);
  const changed = !sortMeta.isDefault || !filterMeta.isDefault;
  const reset = () => { sortMeta.reset(); filterMeta.reset(); };
  const chip = [!sortMeta.isDefault ? `Sorted by ${sortLabel(sort, s)}` : '', filtersOn(filters) ? `${filtersOn(filters)} filter${filtersOn(filters) > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
  const table = view === 'detailed' && mode === 'table' && s.defs.length > 0;
  // The number columns: the stats this type's items have (a new game needs no setup), as many as fit.
  const cols = useMemo(() => rowColumns(s.defs, items), [s.defs, items]);
  // What every row would say is said once, over them; the rows then say how they differ.
  const apart = useMemo(() => (view === 'simple' ? apartBy(items, s) : undefined), [view, items, s]);
  const legend = view === 'detailed' && !table && cols.length > 0;
  const sym = s.catKey ? s.block.symbols?.[name] : undefined;
  // Tapping a column's name sorts by it, best first; again, worst first; again, back to the default.
  const sortBy = (key: string) => setSort(sort === statSort(key) ? statSort(key, true) : sort === statSort(key, true) ? initial : statSort(key));

  return (
    <section data-section={name} aria-label={name} className="relative">
      <div data-mark={name} aria-hidden="true" />
      {/* One line, pinned under the chip row while the section scrolls past: the name and count, search and
          filter for the section in view, and the columns' names, which sort. */}
      <div className={'sticky z-10 flex items-center gap-x-1 bg-card pb-1.5 pt-2.5 ' + (stuck ? 'shadow-[0_6px_10px_-8px_rgb(0_0_0/0.35)]' : '')}
        style={{ top: `calc(var(--items-top) + ${CHIPS_H})` }}>
        <h3 className="flex min-w-0 shrink items-center gap-1.5 font-display text-base leading-tight">
          {sym && <BlockIcon name={sym} size={16} className="shrink-0" style={{ color: wordColor(s.color) }} />}
          <span className="truncate">{name}</span>
          <span className="shrink-0 font-sans text-sm font-normal text-muted">{filtered.length < items.length ? `${filtered.length} of ${items.length}` : items.length}</span>
          {holds?.length ? <span className="min-w-0 truncate font-sans text-xs font-normal text-muted">· {holds.join(', ')}</span> : null}
        </h3>
        {/* Search and filter on every section, shown for the one in view (Matt, 2026-12-13: a short section
            without them looked broken). */}
        {current && (
          <span className="flex shrink-0 items-center">
            <Tip bare text={`Search ${name}`}><button type="button" onClick={() => s.onSearch(name)} aria-label={`Search ${name}`} className="grid size-7 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
              <Search size={16} aria-hidden="true" />
            </button></Tip>
            <Tip bare text={changed ? `Sort & filter: ${chip}` : 'Sort & filter'}><button type="button" onClick={() => setSheet(true)} aria-label="Sort and filter" className="relative grid size-7 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
              <SlidersHorizontal size={16} aria-hidden="true" />
              {/* Yellow: the player's own choice is on. */}
              {changed && <span className="absolute right-0.5 top-0.5 size-2 rounded-full bg-signal ring-2 ring-card" aria-hidden="true" />}
            </button></Tip>
          </span>
        )}
        {legend && (
          <span role="group" aria-label={`Sort ${name} by`} className="ml-auto flex shrink-0 gap-1 pr-1.5">
            {cols.map(({ def: d, room }) => {
              const on = sort === statSort(d.key) || sort === statSort(d.key, true);
              return (
                <Tip key={d.key} bare text={on ? (sort.endsWith(':worst') ? `${d.label}, worst first. Tap for the usual order` : `${d.label}, best first. Tap for worst first`) : `Sort by ${d.label}`}>
                  <button type="button" onClick={() => sortBy(d.key)} aria-pressed={on} aria-label={`Sort by ${d.label}`}
                    className={'h-6 w-8 rounded-md text-[10px] font-bold ' + ROOM[room] + (on ? ' bg-ink text-white' : ' text-muted hover:bg-card-2 hover:text-ink')}>
                    {statAbbr(d.label)}{on && (sort.endsWith(':worst') ? '↑' : '↓')}
                  </button>
                </Tip>
              );
            })}
          </span>
        )}
      </div>
      {apart && <p className="px-1.5 pb-1.5 text-xs leading-relaxed text-muted">{apart.said.join(' ')}</p>}
      {changed && <div className="flex pb-1"><ResetChip label={chip} onReset={reset} /></div>}

      <div className="[contain-intrinsic-size:auto_30rem] [content-visibility:auto]">
        {list.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">Nothing here with those filters. <button type="button" onClick={reset} className="font-bold underline">Clear them</button></p>
        ) : table ? (
          <div className="pb-3">
            <StatTable block={{ ...s.block, stats: s.defs }} entries={list} among={wide ? s.all : items} sort={sort.startsWith('stat:') ? sort : ''} onSort={setSort} onOpen={s.onOpen} color={s.color} />
          </div>
        ) : (
          // Items without numbers get the same rows, with what they do and where to get them in place of the numbers
          // (Build 5, 2026-12-19: OoT's Items looked like another app beside FE:FW's Weapons).
          <ul className="grid pb-2">{list.map((e) => <DetailRow key={e.id} e={e} among={items} s={s} cols={cols} sort={sort} plain={view === 'simple' ? name : undefined} apart={apart} onFilterSymbol={(id) => setFilters({ ...filters, sym: [id] })} />)}</ul>
        )}
      </div>
      {sheet && (
        <SortSheet name={name} items={items} count={list.length} view={view} s={s} sort={sort} initial={initial} onSort={setSort} filters={filters} onFilters={setFilters}
          mode={mode} onMode={setMode} wide={wide} onWide={setWide} onReset={reset} onClose={() => setSheet(false)} />
      )}
    </section>
  );
});

/** What's in an item's small square: its picture (framed), else its type's symbol in the Page color, else one of the
 *  Village's generic glyphs for its kind (a sword, a flask...: ItemGlyph, Build 5), else, last, its initials. */
function Glyph({ e, block, color, px }: { e: Entry; block: Block; color: string; px: number }) {
  if (e.icon) {
    return (
      <span className="relative shrink-0 overflow-hidden rounded-lg bg-card-2" style={{ width: px, height: px }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small uploaded picture */}
        <img src={e.icon} alt="" loading="lazy" className={e.iconFrame ? '' : 'size-full object-cover'} style={e.iconFrame ? frameStyle(e.iconFrame, 1) : undefined} />
      </span>
    );
  }
  const symbol = symbolFor(e, block);
  const kind = symbol ? undefined : itemKind(e.name, e.categories[block.filters?.[0] ?? ''] ?? Object.values(e.categories)[0]);
  return (
    <span className="grid shrink-0 place-items-center rounded-lg text-[11px] font-bold" style={{ width: px, height: px, background: `color-mix(in srgb, ${color} 13%, var(--card))`, color: wordColor(color) }}>
      {symbol ? <BlockIcon name={symbol} size={Math.round(px * 0.56)} strokeWidth={2.2} /> : kind ? <ItemGlyph kind={kind} size={Math.round(px * 0.56)} /> : initials(e.name)}
    </span>
  );
}

/** A letter rank as a small chip in its metal (E bronze up to S). */
function RankChip({ r, className = '' }: { r: string; className?: string }) {
  const k = metalKey(r);
  return (
    <span className={'grid h-4 min-w-4 place-items-center rounded px-0.5 text-[10px] font-black leading-none ' + className}
      style={{ background: `linear-gradient(135deg, var(--metal-${k}-from), var(--metal-${k}-to))`, color: `var(--metal-${k}-ink)` }}>{r.trim().toUpperCase()}</span>
  );
}

/** The "Got it" mark: a small solid piece with a tick (nothing until you have it). */
function GotMark({ size = 14 }: { size?: number }) {
  return <Piece size={size} color="var(--leaf)" label="Got it"><Check size={Math.round(size * 0.55)} strokeWidth={3.5} aria-hidden="true" /></Piece>;
}

/**
 * A detailed row: the item's square (with its rank), its name, its symbols and kinds of source, and the headline
 * numbers heat-colored within its type. Tapping opens it in place: every number as a bar against the best of its
 * type, what it does, where to get it, who can use it, Compare and the full card.
 */
export function DetailRow({ e, among, s, cols, sort, plain, apart, onFilterSymbol }: { e: Entry; among: Entry[]; s: Shared; cols: { def: StatDef; room: 0 | 1 | 2 }[]; sort: string;
  /** An item without numbers (its section's name): its Type, what it does and where to get it, under its name. */
  plain?: string;
  /** What the whole section says already, over its rows, and the tags this row shows instead. */
  apart?: Apart; onFilterSymbol?: (id: string) => void }) {
  const open = s.openRow === e.id;
  const lines = plain !== undefined ? plainLines(e, s, plain, apart) : null;
  const syms = symbolsOf(e, s);
  const kinds = kindsOf(e, s);
  const rank = s.rankKey ? e.categories[s.rankKey] : undefined;
  const got = s.ticks.has(gotKey(s.block, e));
  const hasNumbers = cols.some(({ def: d }) => typeof e.stats?.[d.key] === 'number');
  return (
    // Every other row has a faint wash, so a long list reads across. Opened, the row and its details are one card:
    // a light wash of the Page color behind both, one edge around them (Matt, 2026-12-14: it looked disconnected).
    <li className={open ? 'my-1 rounded-xl' : 'rounded-lg even:bg-card-2/70'}
      style={open ? { background: `color-mix(in srgb, ${s.color} 9%, var(--card))`, boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${s.color} 45%, transparent)` } : undefined}>
      <button type="button" onClick={() => s.onRow(e.id)} aria-expanded={open} className={'flex w-full items-center gap-2.5 rounded-lg px-1.5 py-2 text-left' + (open ? '' : ' hover:bg-card-2')}>
        <span className="relative shrink-0">
          <Glyph e={e} block={s.block} color={s.color} px={34} />
          {rank && isRank(rank) && <RankChip r={rank} className="absolute -bottom-1 -right-1.5 ring-2 ring-card" />}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-bold">{e.name}</span>
            {got && <GotMark />}
            {lines?.type && <span className="shrink-0 text-xs text-muted">{lines.type}</span>}
          </span>
          {(syms.length > 0 || kinds.length > 0 || lines?.does) && (
            <span className="flex min-w-0 items-center gap-1 overflow-hidden">
              {syms.slice(0, 3).map((x) => <SymbolBadge key={x.id} s={x} size={18} />)}
              {syms.length > 3 && <span className="text-[11px] font-bold text-muted">+{syms.length - 3}</span>}
              {kinds.slice(0, 2).map((k) => <SourceBadge key={k.name} kind={k} className="ml-0.5" />)}
              {lines?.does && <span className="min-w-0 truncate text-xs text-muted">{lines.does}</span>}
            </span>
          )}
          {lines?.where && (
            <span className="flex min-w-0 items-center gap-1 text-xs text-muted">
              <MapPin size={12} className="shrink-0" style={{ color: wordColor(s.color) }} aria-label="Where to get it" />
              <span className="min-w-0 truncate">{lines.where}</span>
            </span>
          )}
        </span>
        {hasNumbers && (
          <span className="flex shrink-0 gap-1" aria-label={cols.map(({ def: d }) => `${d.label} ${e.stats?.[d.key] ?? 'none'}`).join(', ')}>
            {cols.map(({ def: d, room }) => {
              const facts = statFacts(d, e, among);
              return (
                <span key={d.key} className={'w-8 rounded-md text-center text-[13px] font-bold leading-[1.625rem] tabular-nums ' + ROOM[room] + (sort.startsWith(statSort(d.key)) ? ' ring-2 ring-ink' : ' ring-1 ring-line')}
                  style={{ background: facts ? heatFill(facts.goodness, s.color) : 'var(--card-2)' }}>{e.stats?.[d.key] ?? '–'}</span>
              );
            })}
          </span>
        )}
      </button>
      {open && <Opened e={e} among={among} s={s} syms={syms} onFilterSymbol={onFilterSymbol} />}
    </li>
  );
}

/** What an item does, in a line: the first of its long texts. */
const doesLine = (e: Entry, s: Shared) => shownFields(s.block).filter((f) => f.kind === 'longtext' && !f.spoiler && f.key !== s.srcField?.key)
  .map((f) => valueOf(e, f).text).find(Boolean)?.split('\n')[0];

/** What all of a section's items say they do, and the tags that tell them apart; nothing when they don't all say something. */
interface Apart { said: string[]; tags: FieldDef[] }
function apartBy(items: Entry[], s: Shared): Apart | undefined {
  const said = saidByAll(items.map((e) => doesLine(e, s)));
  if (!said.length) return undefined;
  return { said, tags: shownFields(s.block).filter((f) => f.kind === 'tag' && !f.spoiler && f.key !== (s.catKey ?? s.block.filters?.[0]) && f.key !== s.rankKey
    && differs(items.map((e) => tagText(e.categories[f.key])))) };
}

/** A plain row's lines (an item without numbers): its Type when its section isn't that Type, the first line of what it
 *  does, and the places it's got from (kinds of source show as badges already, so only their places here). */
function plainLines(e: Entry, s: Shared, section: string, apart?: Apart) {
  const typeKey = s.catKey ?? s.block.filters?.[0];
  const type = typeKey ? e.categories[typeKey]?.trim() : undefined;
  const tags = (apart?.tags ?? []).map((f) => ({ f, text: tagText(e.categories[f.key]) })).filter((x) => x.text).map(({ f, text }) => (f.named ? `${f.label}: ${text}` : text));
  const does = [...tags, ownWords(doesLine(e, s), apart?.said ?? [])].filter(Boolean).join(' · ');
  // Where to get it: the list with kinds of source, else any list called that (OoT's has no kinds).
  const whereField = s.srcField ?? shownFields(s.block).find((f) => f.kind === 'list' && !f.spoiler && /\bwhere\b/i.test(`${f.key} ${f.label}`));
  const where = whereField ? (valueOf(e, whereField).text ?? '').split('\n').map((l) => sourceLine(l, s.kinds).text).filter(Boolean)
    .map((t) => listItems(t)[0]?.name ?? t).join(', ') : '';
  return { type: type && type !== section ? type : undefined, does, where };
}

/** A row opened in place. */
function Opened({ e, among, s, syms, onFilterSymbol }: { e: Entry; among: Entry[]; s: Shared; syms: GameSymbol[]; onFilterSymbol?: (id: string) => void }) {
  const fields = shownFields(s.block);
  const text = (f: FieldDef) => {
    const v = valueOf(e, f);
    return (s.route !== 'all' ? v.byRoute.find(([r]) => r === s.route)?.[1] : undefined) ?? v.text ?? v.byRoute[0]?.[1];
  };
  const does = fields.find((f) => f.kind === 'longtext' && !f.spoiler && text(f));
  const where = s.srcField && !s.srcField.spoiler ? text(s.srcField) : undefined;
  const who = whoOf(e, s);
  const inCompare = s.cmp.includes(e.id);
  const numbers = s.defs.filter((d) => typeof e.stats?.[d.key] === 'number');
  // A reach like Range (a short text of a number or a span) sits with the numbers.
  const spans = fields.filter((f) => (f.kind === 'text' || f.kind === 'number') && !isCategory(f) && !f.spoiler && parseSpan(text(f)));
  return (
    <div className="mx-3 grid gap-3 border-t pb-3 pt-3 text-sm" style={{ borderColor: `color-mix(in srgb, ${s.color} 30%, transparent)` }}>
      {numbers.length > 0 && (
        <div className="grid gap-1">
          {numbers.map((d) => {
            const v = e.stats![d.key];
            const vals = among.map((x) => x.stats?.[d.key]).filter((x): x is number => typeof x === 'number');
            const best = d.better === 'high' ? Math.max(...vals) : Math.min(...vals);
            const worst = d.better === 'high' ? Math.min(...vals) : Math.max(...vals);
            // Against the best of its type: higher-is-better from zero, lower-is-better from the worst.
            // Everyone at 0 (a type with no crit) shows an empty bar, not a full one.
            const pct = d.better === 'high' ? (best > 0 ? v / best : 0) : (worst === best ? 1 : 0.15 + 0.85 * (worst - v) / (worst - best));
            return (
              <div key={d.key} className="grid grid-cols-[4.5rem_2rem_minmax(0,1fr)] items-center gap-2 text-xs">
                <span className="font-bold text-muted">{d.label}</span>
                <span className="text-right font-bold tabular-nums">{v}</span>
                <span className="h-2 overflow-hidden rounded-full bg-card"><span className="block h-full rounded-full" style={{ width: `${pct > 0 ? Math.max(4, Math.min(100, pct * 100)) : 0}%`, background: s.color }} /></span>
              </div>
            );
          })}
          {spans.map((f) => (
            <div key={f.key} className="grid grid-cols-[4.5rem_2rem_minmax(0,1fr)] items-center gap-2 text-xs">
              <span className="font-bold text-muted">{f.label}</span>
              <span className="text-right font-bold tabular-nums">{text(f)!.replace('-', '–')}</span>
            </div>
          ))}
          <p className="text-[11px] text-muted">Bars compare with the best in this section.</p>
        </div>
      )}
      {does && <p className="leading-relaxed">{text(does)}</p>}
      {syms.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {syms.map((x) => onFilterSymbol ? (
            <Tip key={x.id} bare text={`Show only ${x.name}`}><button type="button" onClick={() => onFilterSymbol(x.id)} className="rounded-full hover:ring-1 hover:ring-ink"><SymbolPill s={x} /></button></Tip>
          ) : <SymbolPill key={x.id} s={x} />)}
        </div>
      )}
      {where && (
        <div><h4 className="mb-1 text-xs font-bold text-muted">{s.srcField!.label}</h4><SourceLines text={where} kinds={s.kinds} draw={(t) => <RichText text={t} skip={e.name} />} /></div>
      )}
      {who.length > 0 && (
        <div>
          <h4 className="mb-1 text-xs font-bold text-muted">{s.whoField!.label}</h4>
          <p className="flex flex-wrap gap-1.5">{who.slice(0, 12).map((w) => <span key={w.name} className="rounded-full bg-card px-2 py-0.5 text-xs"><b>{w.name}</b>{w.note && <span className="text-muted"> {w.note}</span>}</span>)}
            {who.length > 12 && <span className="text-xs text-muted">+{who.length - 12} more</span>}</p>
        </div>
      )}
      {/* No numbers to compare (a material, a piece of furniture): the rest of what's known, so opening it always tells you something. */}
      {!numbers.length && (
        <QuickFields entry={e} block={s.block} route={s.route} routes={s.routes} color={s.color} onGo={s.onOpen}
          skip={[s.catKey, s.rankKey, s.symField?.key, where ? s.srcField?.key : undefined, who.length ? s.whoField?.key : undefined]} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {s.defs.length > 0 && (
          <button type="button" onClick={() => s.onCompare(e.id)} aria-pressed={inCompare}
            className={'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ' + (inCompare ? 'bg-ink text-white' : 'border-[1.5px] border-dashed border-ink')}>
            <Check size={13} aria-hidden="true" />{inCompare ? 'In Compare' : 'Compare'}
          </button>
        )}
        <button type="button" onClick={() => s.onOpen(e)} className="inline-flex h-8 items-center gap-0.5 rounded-full px-2 text-xs font-bold hover:underline" style={{ color: wordColor(s.color) }}>
          Full card<ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** A sheet from the bottom of the screen (over everything, in the screen's skin). Escape or a tap outside closes it. */
function Sheet({ title, onClose, children, footer, wide = false, fill = false }: {
  title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
  /** Wider on a computer (Compare). */
  wide?: boolean;
  /** The children lay out their own scrolling (Compare's table, whose header sticks inside it). */
  fill?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    box.current?.querySelector<HTMLElement>('button, input, select')?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <Overlay onClose={onClose} className="flex items-end justify-center bg-ink/40 sm:items-center">
        <div ref={box} role="dialog" aria-modal="true" aria-label={title} onClick={(ev) => ev.stopPropagation()} className={'flex max-h-[86dvh] w-full flex-col rounded-t-3xl bg-card text-ink shadow-2xl sm:rounded-3xl ' + (wide ? 'max-w-3xl' : 'max-w-md')}>
          <div className="flex items-center gap-2 px-4 pb-1 pt-3">
            <h2 className="flex-1 font-display text-lg">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-card-2"><X size={18} aria-hidden="true" /></button>
          </div>
          {fill ? <div className="flex min-h-0 flex-1 flex-col pb-2">{children}</div> : <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>}
          {footer && <div className="flex items-center gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
    </Overlay>
  );
}

/** A section's sort, view and filters. Everything applies as it's tapped; the button closes the sheet. */
function SortSheet({ name, items, count, view, s, sort, initial, onSort, filters, onFilters, mode, onMode, wide, onWide, onReset, onClose }: {
  name: string; items: Entry[]; count: number; view: 'simple' | 'detailed'; s: Shared; sort: string; initial: string; onSort: (v: string) => void;
  filters: Filters; onFilters: (f: Filters) => void; mode: 'list' | 'table'; onMode: (m: 'list' | 'table') => void; wide: boolean; onWide: (w: boolean) => void;
  onReset: () => void; onClose: () => void;
}) {
  const options = view === 'detailed'
    ? [...(s.rankKey && items.some((e) => isRank(e.categories[s.rankKey!])) ? ['rank'] : []),
      ...s.defs.filter((d) => items.some((e) => typeof e.stats?.[d.key] === 'number')).map((d) => statSort(d.key)), 'az', 'za']
    : ['az', 'za'];
  const syms = s.set.filter((x) => items.some((e) => symbolsOf(e, s).some((y) => y.id === x.id)));
  const kinds = s.kinds.filter((k) => items.some((e) => kindsOf(e, s).includes(k)));
  const who = [...new Set(items.flatMap((e) => whoOf(e, s).map((w) => w.name)))].sort();
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chipClass = (on: boolean) => 'inline-flex h-8 items-center gap-1.5 rounded-full pl-1 pr-3 text-sm font-bold ring-1 ' + (on ? 'bg-ink text-white ring-ink' : 'bg-card ring-line hover:ring-ink');
  return (
    <Sheet title={`${name}: sort & filter`} onClose={onClose}
      footer={<>
        <button type="button" onClick={onReset} className="rounded-full px-3 py-2 text-sm font-bold underline-offset-2 hover:underline">Reset</button>
        <button type="button" onClick={onClose} className="btn-primary flex-1 rounded-full px-4 py-2.5 text-sm font-bold">Show {count}</button>
      </>}>
      <h3 className="mt-2 text-xs font-bold text-muted">Sort</h3>
      <div role="radiogroup" aria-label="Sort" className="mt-1 grid">
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={sort === o} onClick={() => onSort(o)} className="flex items-center gap-2.5 rounded-lg px-1 py-2 text-left text-sm hover:bg-card-2">
            <span className={'size-[18px] shrink-0 rounded-full ' + (sort === o ? 'border-[6px] border-ink' : 'border-2 border-line')} />
            {sortLabel(o, s)}{o === initial && <span className="ml-auto text-xs text-muted">default</span>}
          </button>
        ))}
      </div>
      {view === 'detailed' && s.defs.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-bold text-muted">Show as</h3>
          <div role="radiogroup" aria-label="Show as" className="mt-1 flex gap-1 rounded-full bg-card-2 p-1">
            {([['list', 'List', List], ['table', 'Table', Table2]] as const).map(([m, label, Icon]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => onMode(m)}
                className={'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold ' + (mode === m ? 'bg-signal text-ink' : 'text-muted hover:text-ink')}>
                <Icon size={15} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          {mode === 'table' && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={wide} onChange={(ev) => onWide(ev.target.checked)} className="size-4 accent-[var(--ink)]" />
              Color against every item in {s.block.title}, not just {name}
            </label>
          )}
        </>
      )}
      {syms.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-bold text-muted">Symbol</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {syms.map((x) => (
              <button key={x.id} type="button" aria-pressed={filters.sym.includes(x.id)} onClick={() => onFilters({ ...filters, sym: toggle(filters.sym, x.id) })} className={chipClass(filters.sym.includes(x.id))}>
                <SymbolBadge s={x} size={22} tip={false} />{x.name}
              </button>
            ))}
          </div>
        </>
      )}
      {kinds.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-bold text-muted">{s.srcField?.label ?? 'Where to get it'}</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {kinds.map((k) => (
              <button key={k.name} type="button" aria-pressed={filters.src.includes(k.name)} onClick={() => onFilters({ ...filters, src: toggle(filters.src, k.name) })} className={chipClass(filters.src.includes(k.name)) + ' pl-3'}>
                {k.symbol && <BlockIcon name={k.symbol} size={14} />}{k.name}
              </button>
            ))}
          </div>
        </>
      )}
      {who.length > 0 && (
        <label className="mt-3 grid gap-1">
          <span className="text-xs font-bold text-muted">Usable by</span>
          <select value={filters.who} onChange={(ev) => onFilters({ ...filters, who: ev.target.value })} className="rounded-xl bg-card-2 px-3 py-2 text-base ring-1 ring-line">
            <option value="">Anyone</option>
            {who.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
      )}
    </Sheet>
  );
}

/** One row of Compare: a field (or a number) across the items picked. */
interface CmpRow {
  key: string; label: string; tab: 'stats' | 'details'; values: (string | number | undefined)[];
  kind: 'rank' | 'stat' | 'span' | 'tag' | 'symbols' | 'source' | 'who' | 'text'; def?: StatDef; spoiler?: boolean;
}

/** Compare's rows, in Set up order (Matt, 2026-12-14: compare every field an item has, not only its numbers): Stats
 *  holds the rank, every number and any reach like Range; Details holds everything else. A row empty for every item
 *  is left out, so a new game's items compare with no setup. */
function compareRows(items: Entry[], s: Shared): CmpRow[] {
  const fields = shownFields(s.block);
  const text = (e: Entry, f: FieldDef) => {
    const v = valueOf(e, f);
    return (s.route !== 'all' ? v.byRoute.find(([r]) => r === s.route)?.[1] : undefined) ?? v.text ?? v.byRoute[0]?.[1];
  };
  const stats: CmpRow[] = [];
  const details: CmpRow[] = [];
  if (s.rankKey) stats.push({ key: 'rank', label: 'Rank', tab: 'stats', kind: 'rank', values: items.map((e) => e.categories[s.rankKey!]) });
  for (const d of s.defs) {
    const values = items.map((e) => e.stats?.[d.key]);
    if (values.some((v) => typeof v === 'number')) stats.push({ key: `stat:${d.key}`, label: d.label, tab: 'stats', kind: 'stat', def: d, values });
  }
  for (const f of fields) {
    if (f.kind === 'chart' || f.kind === 'picture' || f.key === s.rankKey) continue;
    const values = items.map((e) => text(e, f));
    if (!values.some(Boolean)) continue;
    const base = { key: f.key, label: f.label, values, spoiler: f.spoiler };
    if ((f.kind === 'text' || f.kind === 'number') && !isCategory(f) && isMeasure(values)) stats.push({ ...base, tab: 'stats', kind: 'span' });
    else details.push({ ...base, tab: 'details', kind: f === s.symField ? 'symbols' : f === s.srcField ? 'source' : f === s.whoField ? 'who' : isCategory(f) ? 'tag' : 'text', ...(f.many ? { values: values.map((v) => tagText(v) || undefined) } : {}) });
  }
  return [...stats, ...details];
}

/** Up to eight items side by side, laid out like the heatmap turned on its side (Matt, 2026-12-14): each item a
 *  column, each field a row, the row names pinned on the left and the item names at the top. Stats and Details tabs,
 *  and "Differences only" hides rows where every item matches. Numbers are colored among the items picked, the best
 *  in each row bold with an edge (ties for best all marked; all equal, none). */
function CompareSheet({ items, s, onClose, onRemove }: { items: Entry[]; s: Shared; onClose: () => void; onRemove: (id: string) => void }) {
  const rows = useMemo(() => compareRows(items, s), [items, s]);
  const hasStats = rows.some((r) => r.tab === 'stats'), hasDetails = rows.some((r) => r.tab === 'details');
  // View settings: the default on every visit, held while the player stays on the page.
  const [picked, setTab] = useViewSetting<'stats' | 'details'>(`${s.gameId}:${s.block.id}:compare:tab`, 'stats');
  const tab = hasStats && hasDetails ? picked : hasStats ? 'stats' : 'details';
  const [diffOnly, setDiffOnly] = useViewSetting(`${s.gameId}:${s.block.id}:compare:diff`, false);
  const [shown, setShown] = useState<Set<string>>(() => new Set());
  const inTab = rows.filter((r) => r.tab === tab);
  const visible = diffOnly ? inTab.filter((r) => differs(r.values)) : inTab;
  const hidden = inTab.length - visible.length;
  const wide = tab === 'details';
  const box = useRef<HTMLDivElement>(null);
  const more = useSideMore(box, `${tab}:${diffOnly}:${items.length}`);
  const open = (e: Entry) => { onClose(); s.onOpen(e); };

  const cell = (r: CmpRow, e: Entry, i: number) => {
    const v = r.values[i];
    const empty = v === undefined || v === '';
    if (r.spoiler && !shown.has(r.key) && !empty) {
      return <button type="button" onClick={() => setShown(new Set(shown).add(r.key))} className="w-full rounded-md bg-card-2 py-1.5 text-[11px] font-bold text-muted">Spoiler · Show</button>;
    }
    if (empty) return <span className="block text-center text-muted">–</span>;
    switch (r.kind) {
      case 'rank': return <span className="grid place-items-center">{isRank(String(v)) ? <RankChip r={String(v)} /> : String(v)}</span>;
      case 'span': {
        const span = parseSpan(String(v));
        const reach = Math.max(...r.values.map((x) => parseSpan(String(x ?? ''))?.[1] ?? 0));
        return (
          <span className="grid justify-items-center gap-1">
            <span className="font-bold tabular-nums">{String(v).replace('-', '–')}</span>
            {span && reach > 1 && reach <= 10 && (
              <span aria-hidden="true" className="flex gap-0.5">
                {Array.from({ length: reach }, (_, k) => <span key={k} className="size-1.5 rounded-[2px]" style={{ background: k + 1 >= span[0] && k + 1 <= span[1] ? s.color : 'var(--line)' }} />)}
              </span>
            )}
          </span>
        );
      }
      case 'symbols': return <span className="flex flex-wrap gap-0.5">{symbolsOf(e, s).map((x) => <SymbolBadge key={x.id} s={x} size={18} />)}</span>;
      case 'source': return <SourceLines text={String(v)} kinds={s.kinds} className="[&>li]:gap-1 [&>li]:text-[11px]" />;
      case 'who': {
        const who = whoOf(e, s);
        return <span className="block text-[11px] leading-snug">{who.slice(0, 6).map((w) => w.name).join(', ')}{who.length > 6 && <span className="text-muted"> +{who.length - 6}</span>}</span>;
      }
      default: return <span className="line-clamp-4 whitespace-pre-line text-[11px] leading-snug">{String(v)}</span>;
    }
  };

  return (
    <Sheet title={`Compare · ${items.length}`} onClose={onClose} wide fill
      footer={<button type="button" onClick={onClose} className="btn-primary flex-1 rounded-full px-4 py-2.5 text-sm font-bold">Done</button>}>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
        {hasStats && hasDetails && (
          <div role="tablist" aria-label="Compare" className="flex rounded-full bg-card-2 p-0.5">
            {(['stats', 'details'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={'rounded-full px-3.5 py-1.5 text-sm font-bold ' + (tab === t ? 'bg-ink text-white' : 'text-muted hover:text-ink')}>{t === 'stats' ? 'Stats' : 'Details'}</button>
            ))}
          </div>
        )}
        <button type="button" role="switch" aria-checked={diffOnly} onClick={() => setDiffOnly(!diffOnly)} className="ml-auto inline-flex items-center gap-2 text-sm font-bold">
          <span aria-hidden="true" className={'relative h-5 w-8 rounded-full transition-colors ' + (diffOnly ? 'bg-ink' : 'bg-line')}>
            <span className={'absolute top-0.5 size-4 rounded-full bg-card shadow transition-[left] ' + (diffOnly ? 'left-3.5' : 'left-0.5')} />
          </span>
          Differences only
        </button>
      </div>
      {/* How far along, when the items don't all fit. */}
      <div aria-hidden="true" className={'mx-4 mb-1 h-[3px] rounded-full bg-card-2 ' + (more.seen < 1 ? '' : 'invisible')}>
        <div className="h-full rounded-full bg-ink" style={{ width: `${more.seen * 100}%`, marginLeft: `${more.at * (1 - more.seen) * 100}%` }} />
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* No gaps between cells (spacing sits inside each one), so the pinned names and the pinned row of items are
            solid edge to edge and nothing scrolling shows past them (Matt, 2026-12-15). */}
        <div ref={box} className="min-h-0 flex-1 overflow-auto overscroll-contain pr-2" style={{ scrollbarWidth: 'none' }}>
          <table aria-label="Compare" className="border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-20 bg-card" />
                {items.map((e) => (
                  <th key={e.id} scope="col" className="sticky top-0 z-10 bg-card px-[3px] pb-1.5 pt-1 align-bottom font-normal">
                    <div className={'grid justify-items-center gap-1 text-center ' + (wide ? 'w-32' : 'w-[4.75rem]')}>
                      <Glyph e={e} block={s.block} color={s.color} px={28} />
                      <button type="button" onClick={() => open(e)} className="line-clamp-2 text-xs font-bold leading-tight hover:underline">{e.name}</button>
                      <button type="button" onClick={() => onRemove(e.id)} aria-label={`Take ${e.name} out of Compare`} className="text-[11px] text-muted underline">Remove</button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const nums = r.kind === 'stat' ? r.values.map((v) => (typeof v === 'number' ? v : undefined)) : null;
                const best = nums && r.def ? bestValue(nums, r.def.better) : undefined;
                const heat = nums && r.def ? heatAmong(nums, r.def.better) : null;
                return (
                  <tr key={r.key}>
                    <th scope="row" className={'sticky left-0 z-[1] w-[6.25rem] min-w-[6.25rem] bg-card pl-4 pr-1.5 text-left text-[11px] font-bold leading-tight text-muted ' + (r.tab === 'details' ? 'pt-2.5 align-top' : 'align-middle')}>
                      {r.label}{r.def?.better === 'low' && <span className="block font-normal">lower is better</span>}
                    </th>
                    {items.map((e, i) => {
                      const top = best !== undefined && nums![i] === best;
                      const g = heat?.[i];
                      return (
                        // h-px lets the box inside fill the whole row's height.
                        <td key={e.id} aria-label={top ? `${nums![i]}, the best` : undefined} className="h-px p-[1.5px] align-top">
                          <div className={'h-full rounded-lg px-1.5 py-1.5 ' + (r.kind === 'stat' ? 'grid place-items-center font-bold tabular-nums ' : r.kind === 'rank' || r.kind === 'span' ? 'grid place-items-center ' : '') + (top ? 'font-black' : '')}
                            style={{ background: typeof g === 'number' ? heatFill(g, s.color) : 'var(--card-2)', ...(top ? { boxShadow: `inset 0 0 0 2px ${s.color}` } : {}) }}>
                            {r.kind === 'stat' ? (nums![i] ?? <span className="font-normal text-muted">–</span>) : cell(r, e, i)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr><td colSpan={items.length + 1} className="py-6 text-center text-sm text-muted">Every row matches.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {more.left && <SideArrow side="left" onClick={() => box.current?.scrollBy({ left: -box.current.clientWidth * 0.7, behavior: 'smooth' })} />}
        {more.right && <SideArrow side="right" onClick={() => box.current?.scrollBy({ left: box.current.clientWidth * 0.7, behavior: 'smooth' })} />}
      </div>
      <p className="px-4 pt-1.5 text-xs text-muted">
        {tab === 'stats' ? 'The best in each row is bold with an edge. Ties for best are all marked.' : 'Tap a name for its full card.'}
        {hidden > 0 && ` ${hidden} matching row${hidden === 1 ? '' : 's'} hidden.`}
      </p>
    </Sheet>
  );
}

/** An arrow at the side of Compare with more beyond it (as ScrollRow's: Compare scrolls both ways, so it can't be one). */
function SideArrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={side === 'left' ? 'Earlier items' : 'More items'}
      className={'absolute top-1/2 z-30 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-card shadow-md ring-1 ring-line hover:ring-ink ' + (side === 'left' ? 'left-1' : 'right-1')}>
      <ChevronRight size={16} aria-hidden="true" className={side === 'left' ? 'rotate-180' : ''} />
    </button>
  );
}

/** Whether a box has more to either side, how much of it is in view and how far along it is. A mouse wheel moves it
 *  sideways, as every sideways row on the site (ScrollRow), until it's at the end in that direction; then the wheel
 *  scrolls it down as usual (Matt, 2026-12-15). */
function useSideMore(ref: React.RefObject<HTMLElement | null>, again: string) {
  const [m, setM] = useState({ left: false, right: false, seen: 1, at: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const room = el.scrollWidth - el.clientWidth;
      const next = { left: el.scrollLeft > 2, right: el.scrollLeft < room - 2, seen: Math.min(1, el.clientWidth / Math.max(1, el.scrollWidth)), at: room > 0 ? el.scrollLeft / room : 0 };
      setM((p) => (p.left === next.left && p.right === next.right && Math.abs(p.seen - next.seen) < 0.001 && Math.abs(p.at - next.at) < 0.001 ? p : next));
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(update); };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const step = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
      const room = step > 0 ? el.scrollWidth - el.clientWidth - el.scrollLeft : el.scrollLeft;
      if (room < 1) return;
      e.preventDefault();
      el.scrollLeft += step;
    };
    el.addEventListener('scroll', later, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    const seen = new ResizeObserver(later);
    seen.observe(el);
    if (el.firstElementChild) seen.observe(el.firstElementChild);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', later); el.removeEventListener('wheel', onWheel); seen.disconnect(); };
  }, [ref, again]);
  return m;
}

function Nothing({ query, shown, block, onOpen }: { block: Block; query: string; shown: Entry[]; onOpen: (e: Entry) => void }) {
  const near = closest(shown, query, textIn(block));
  return (
    <div className="mt-6 grid justify-items-center gap-2 text-center text-sm text-muted">
      <p>Nothing matches “{query.trim()}”.</p>
      {near.length > 0 && (
        <p className="flex flex-wrap items-center justify-center gap-1.5">
          Did you mean
          {near.map((e) => <button key={e.id} type="button" onClick={() => onOpen(e)} className="rounded-full bg-card-2 px-2.5 py-1 font-bold text-ink ring-1 ring-line hover:ring-ink">{e.name}</button>)}
          ?
        </p>
      )}
    </div>
  );
}

/**
 * A sample row for the Workshop's Set up preview: how an item reads in a detailed section with the builder's
 * choices (headline numbers, symbols, kinds of source), opened so every part shows.
 */
export function ItemRowSample({ e, block, color }: { e: Entry; block: Block; color: string }) {
  const set = useGameSymbols();
  const fields = shownFields(block);
  const defs = allStatDefs(block);
  const srcField = sourceFieldOf(fields);
  const shared: Shared = {
    block, gameId: '', color, route: 'all', routes: [], defs, set, symField: symbolFieldOf(fields), kinds: srcField?.sources ?? [], srcField,
    whoField: fields.find((f) => f.key === WHO && f.kind !== 'longtext'), ticks: new Set(), openRow: e.id, cmp: [], all: [e],
    onRow: () => {}, onCompare: () => {}, onOpen: () => {}, onSearch: () => {},
  };
  const cols = rowColumns(defs, [e]);
  const legend = cols.length > 0;
  return (
    <div className="rounded-2xl bg-card px-3 pt-2">
      {legend && <div aria-hidden="true" className="flex justify-end gap-1 pr-1.5 text-[10px] font-bold text-muted">{cols.map(({ def: d, room }) => <span key={d.key} className={'w-8 text-center ' + ROOM[room]}>{statAbbr(d.label)}</span>)}</div>}
      <ul><DetailRow e={e} among={[e]} s={shared} cols={cols} sort="" /></ul>
    </div>
  );
}
