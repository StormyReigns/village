'use client';

import { useCapturing } from '@/components/capture/capturing';
import { useMemo, useState } from 'react';
import { ChevronDown, EyeOff, LayoutGrid, LayoutList, Lock, Table2 } from 'lucide-react';
import type { Block, Choice, Entry, Route } from '@/data/pages';
import { ScrollRow } from '@/components/ScrollRow';
import { EntryPiece } from '@/components/EntryPiece';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip, ViewSelect } from '@/components/ViewSelect';
import { byStat } from '@/lib/stats';
import { aboutParts, allStatDefs, isCategory, shownFields, valueOf } from '@/lib/fields';
import { defaultViewOf } from '@/lib/block-views';
import { bandOf, bandOrder, choiceFor, classShape, rankLine } from '@/lib/classes';
import { initials, useOpenEntry } from './entries';
import { EntryAnchor } from './EntryAnchor';
import { entryMark } from './find-entry';
import { FilterChip, OpenPanel, type BlockContext } from './blockParts';
import { cutOf, holdMark, IconMarks, PlayMarks, usePlay } from './MyPlay';
import { StatTable, statSort } from './StatTable';
import { tagText, hasTag, tagCounts } from '@/lib/tags';
import type { Marks } from '@/lib/my-play';

type View = 'ladder' | 'list' | 'compare';

/**
 * Classes (docs/blocks/classes.md): the classes in bands by the Block's first tag (a ladder of
 * tiers in Fire Emblem, roles in World of Warcraft), each band headed by its own card (what the
 * tier takes, what the role does) and holding its classes as pieces with their skill ranks (or
 * chip tag) under the name. A List to scan, and Compare, every class's numbers side by side. A
 * band's header is an entry of its own (`header`), so the community fixes it with a Draft, and
 * tapping it opens it like any card. A class's card is the Characters card, with "Leads to" and
 * "Comes from" (src/lib/classes.ts).
 */
export function Classes({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const play = usePlay();
  const headers = useMemo(() => block.entries.filter((e) => e.header), [block]);
  const classes = useMemo(() => block.entries.filter((e) => !e.header), [block]);
  // What the Block's own setup makes the bands, the skill ranks and the path (src/lib/classes.ts).
  const shape = useMemo(() => classShape(block), [block]);
  // Spoilers open a band at a time (Matt: tapping one band's bar shouldn't open them all). The
  // Page's own spoiler switch still shows everything.
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const shown = useMemo(() => (ctx.spoilers ? classes : classes.filter((e) => !e.spoiler || opened.has(bandOf(e, shape.band)))), [classes, ctx.spoilers, opened, shape.band]);
  const defs = useMemo(() => allStatDefs(block), [block]);
  // View settings: the default on every visit (useViewSetting). The view is the one Set up chose, else the ladder.
  const [stored, setView] = useViewSetting<View>(`${ctx.gameId}:${block.id}:view`, (defaultViewOf(block) as View | undefined) ?? 'ladder');
  const view: View = stored === 'compare' && !defs.length ? 'ladder' : stored;
  const [pick, setPick] = useViewSetting<string | null>(`${ctx.gameId}:${block.id}:pick`, null);
  const [sort, setSort, sortMeta] = useViewSetting<string>(`${ctx.gameId}:${block.id}:sort`, 'az');
  const { set } = useOpenEntry();
  const color = `var(--${ctx.tint})`;
  const open = (e: Entry) => set(`${block.id}.${e.id}`);

  // Chips: the first tag that isn't the bands' (Moves: On foot, Riding, Flying...).
  const chipTag = useMemo(() => shownFields(block).filter((f) => isCategory(f) && f.key !== shape.band && !f.spoiler)
    .find((f) => tagCounts(shown, f.key).length > 1), [block, shown, shape.band]);
  const chipValues = useMemo(() => (chipTag ? tagCounts(shown, chipTag.key) : []), [shown, chipTag]);

  const statDef = useMemo(() => defs.find((d) => sort.startsWith(statSort(d.key))), [defs, sort]);
  const list = useMemo(() => {
    const found = shown.filter((e) => !pick || !chipTag || hasTag(e, chipTag.key, pick));
    const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
    if (sort === 'za') return found.sort((a, b) => byName(b, a));
    if (statDef) return found.sort((a, b) => byStat(statDef, sort.endsWith(':worst'))(a, b) || byName(a, b));
    return found.sort(byName);
  }, [shown, pick, chipTag, sort, statDef]);

  // The ladder: one band per value of the band tag, in the header cards' order, while nothing is ranked.
  const tiers = useMemo(() => bandOrder(block.entries, shape.band, shape.choices), [block, shape.band, shape.choices]);
  const banded = !statDef;
  const bands = useMemo(() => {
    if (!banded) return [{ tier: '', header: undefined, items: list, hidden: 0 }];
    return [...tiers, ''].map((tier) => ({
      tier,
      header: headers.find((h) => bandOf(h, shape.band) === tier),
      items: list.filter((e) => bandOf(e, shape.band) === tier),
      // Classes in this tier hidden as spoilers (Part III), so the band can offer to show them.
      hidden: ctx.spoilers || pick || opened.has(tier) ? 0 : classes.filter((e) => e.spoiler && bandOf(e, shape.band) === tier).length,
    })).filter((b) => b.items.length || b.hidden);
  }, [banded, tiers, headers, list, classes, ctx.spoilers, pick, shape.band, opened]);
  // Under each class's name: its skill ranks when the Block has them, else its chip tag (Plate, Riding...).
  const subline = (e: Entry) => (shape.ranks ? rankLine(e, shape.ranks) : chipTag ? tagText(e.categories[chipTag.key]) : '');

  const views: [View, string, typeof LayoutGrid][] = [['ladder', 'Ladder', LayoutGrid], ['list', 'List', LayoutList], ...(defs.length ? [['compare', 'Compare', Table2] as [View, string, typeof LayoutGrid]] : [])];
  const routeNames = (rs?: Route[]) => (rs ?? []).map((r) => ctx.routes.find((o) => o.key === r)?.label ?? r).join(', ');

  const sortOptions = [{ value: 'az', label: 'A to Z' }, { value: 'za', label: 'Z to A' }, ...defs.map((d) => ({ value: statSort(d.key), label: `Best ${d.label}` })),
    ...(sort.endsWith(':worst') ? [{ value: sort, label: `Worst ${statDef?.label} first` }] : [])];
  // On a phone they start the chips' row, as on Characters (Build 71): one row where there were two.
  const hasChips = Boolean(chipTag) && chipValues.length > 1;
  const controls = (
      <>
        {/* Yellow marks the player's own choice. */}
        <div role="group" aria-label="Show as" className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
          {views.map(([v, label, Icon]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} aria-label={label}
              className={'tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ' + (view === v ? 'bg-signal text-ink' : 'text-muted hover:text-ink')}>
              <Icon size={15} aria-hidden="true" /> <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        {view !== 'compare' ? (
          <ViewSelect value={sort} onChange={setSort} meta={sortMeta} label="Sort" chip="Sorted by" options={sortOptions} />
        ) : !sortMeta.isDefault && (
          // Compare sorts by its column headings; the chip still says so, and resets it.
          <ResetChip label={`Sorted by ${sortOptions.find((o) => o.value === sort)?.label ?? 'a column'}`} onReset={sortMeta.reset} />
        )}
      </>
  );
  return (
    <>
      <div className={'mt-2 flex flex-wrap items-center gap-2 sm:mt-3' + (hasChips ? ' max-sm:hidden' : '')}>{controls}</div>
      {hasChips && chipTag && (
        <ScrollRow className="-mx-1 -mb-1.5 -mt-0.5 flex items-center gap-1.5 px-1 py-2 sm:-mb-1 sm:mt-1" role="group" label={`Filter by ${chipTag.label}`} chips={chipValues.length}>
          <span className="contents sm:hidden [&>*]:shrink-0 [&_button]:py-1 [&_select]:h-8 [&_select]:py-0">{controls}</span>
          <FilterChip on={!pick} tint={ctx.tint} onClick={() => setPick(null)}>All · {shown.length}</FilterChip>
          {chipValues.map(([v, n]) => <FilterChip key={v} on={pick === v} tint={ctx.tint} onClick={() => setPick(pick === v ? null : v)}>{v} · {n}</FilterChip>)}
        </ScrollRow>
      )}

      {list.length === 0 && !bands.some((b) => b.hidden) ? (
        <p className="mt-6 text-center text-sm text-muted">Nothing here with that filter.</p>
      ) : view === 'compare' ? (
        <div className="mt-3">
          <StatTable block={{ ...block, stats: defs }} entries={list} among={shown} sort={sort.startsWith('stat:') ? sort : ''} onSort={setSort} onOpen={open} color={color} />
        </div>
      ) : (
        bands.map((b, i) => (
          <section key={b.tier || 'all'} className={i ? 'mt-5' : 'mt-1 sm:mt-5'} aria-label={b.tier ? `${b.tier} classes` : undefined}>
            {b.tier && <BandHeader tier={b.tier} header={b.header} choice={choiceFor(b.tier, shape.choices)} block={block} count={b.items.length} tint={ctx.tint} onOpen={open} />}
            {view === 'ladder' ? (
              b.items.length > 0 && (
                <ul className="mt-0.5 grid sm:mt-2 grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-x-2 gap-y-3">
                  {b.items.map((e) => <Tile key={e.id} block={block} mark={{ ...entryMark(block.id, e.id), ...holdMark(play?.of(block, e)) }} marks={play?.of(block, e)} e={e} sub={subline(e)} color={color} routes={routeNames(e.routes)} onOpen={() => open(e)} />)}
                </ul>
              )
            ) : (
              <ul className="mt-1 grid">
                {b.items.map((e, i) => <Row key={e.id} block={block} mark={{ ...entryMark(block.id, e.id), ...holdMark(play?.of(block, e)) }} marks={play?.of(block, e)} e={e} sub={shape.ranks ? rankLine(e, shape.ranks) : ''} color={color} first={i === 0} routes={routeNames(e.routes)} tag={chipTag?.key} onOpen={() => open(e)} />)}
              </ul>
            )}
            {b.hidden > 0 && (
              <button type="button" onClick={() => setOpened(new Set([...opened, b.tier]))}
                className="tap spoiler-cover mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-bold text-muted ring-1 ring-line hover:text-ink">
                <EyeOff size={14} aria-hidden="true" /> {b.hidden} {b.hidden === 1 ? 'class' : 'classes'} hidden as spoilers. Tap to show {b.hidden === 1 ? 'it' : 'them'}
              </button>
            )}
          </section>
        ))
      )}
      {/* Prev and next go through the classes only; a tier's card opens on its own (no "3 of 33"). */}
      <OpenPanel block={block} list={bands.flatMap((b) => b.items)} ctx={ctx} />
    </>
  );
}

/** A band's header: its name and how many classes, and what the tier takes (what the role does).
 *  That comes from the band tag's choice, set up in the Block's Set up: its info's first line, with
 *  the rest a tap away. Before tags had lists, a band's own header card did this, and tapping
 *  opened it; a Block that still has one keeps working. */
function BandHeader({ tier, header, choice, block, count, tint, onOpen }: { tier: string; header?: Entry; choice?: Choice; block: Block; count: number; tint: BlockContext['tint']; onOpen: (e: Entry) => void }) {
  const [opened, setMore] = useState(false);
  // A picture of it (Copy as image) shows each band's details.
  const more = useCapturing() || opened;
  // The header card's first filled field in the card's order (Fortune's Weave: "Level 20 · Renown 4 ·
  // Specialty License"), else its description.
  const first = header && shownFields(block).filter((f) => !isCategory(f) && f.kind !== 'chart' && f.kind !== 'tier' && f.kind !== 'picture').map((f) => valueOf(header, f).text).find(Boolean);
  const about = aboutParts(choice?.about);
  const needs = about.short || (first ?? header?.description)?.split('\n')[0];
  const extra = about.short ? about.more : '';
  const inner = (
    <>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-lg leading-tight">{tier}</span>
        {count > 0 && <span className="text-xs font-bold text-muted">{count}</span>}
        {extra && <ChevronDown size={15} className={'ml-auto shrink-0 self-center text-muted transition ' + (more ? 'rotate-180' : '')} aria-hidden="true" />}
      </span>
      {needs && <span className="text-sm text-muted">{needs}</span>}
    </>
  );
  // The band's rule in the Page color, so the ladder reads as rungs.
  const cls = 'grid w-full border-b-2 pb-1 text-left sm:gap-0.5 sm:pb-1.5';
  const rule = { borderColor: `var(--${tint})` };
  if (extra) return (
    <div>
      <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className={cls + ' hover:opacity-80'} style={rule}>{inner}</button>
      {more && <p className="mt-1.5 whitespace-pre-line text-sm">{extra}</p>}
    </div>
  );
  return header && !about.short ? (
    <button type="button" onClick={() => onOpen(header)} className={cls + ' hover:opacity-80'} style={rule} aria-label={`${tier}: about this group`}>{inner}</button>
  ) : <div className={cls} style={rule}>{inner}</div>;
}

/** One class on the ladder: its piece, its name under it like an app icon, and its exam. */
function Tile({ block, e, mark, marks, sub, color, routes, onOpen }: { block: Block; e: Entry; mark: ReturnType<typeof entryMark>; marks?: Marks | null; sub: string; color: string; routes: string; onOpen: () => void }) {
  return (
    <li {...mark} className="min-w-0">
      <EntryAnchor block={block} entry={e} onOpen={onOpen} className="group grid w-full justify-items-center gap-1 rounded-2xl p-1.5 text-center hover:bg-card-2">
        <span className="relative transition group-hover:-translate-y-0.5">
          <EntryPiece size={56} cut={cutOf(marks)} color={color} image={e.icon} frame={e.iconFrame}>{e.icon ? null : initials(e.name)}</EntryPiece>
          <IconMarks marks={marks} className="-bottom-0.5 -right-1" />
        </span>
        <span className="line-clamp-2 w-full text-xs font-bold leading-tight">{e.name}</span>
        {/* Skill ranks are the tile's answer ("can she take it?"), so they get room for three skills on a phone. */}
        {sub && <span className="line-clamp-3 w-full text-[11px] leading-tight text-muted">{sub}</span>}
        {routes && <span className="inline-flex max-w-full items-center gap-0.5 truncate text-[10px] font-bold text-muted"><Lock size={9} strokeWidth={3} aria-hidden="true" />{routes}</span>}
      </EntryAnchor>
    </li>
  );
}

/** One class in the List: piece, name, its exam, how it moves and any route lock in a line. */
function Row({ block, e, mark, marks, sub, color, first, routes, tag, onOpen }: { block: Block; e: Entry; mark: ReturnType<typeof entryMark>; marks?: Marks | null; sub: string; color: string; first: boolean; routes: string; tag?: string; onOpen: () => void }) {
  return (
    <li {...mark} className={first ? '' : 'border-t border-line'}>
      <EntryAnchor block={block} entry={e} onOpen={onOpen} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left hover:bg-card-2">
        <EntryPiece size={44} cut={cutOf(marks)} color={color} image={e.icon} frame={e.iconFrame}>{e.icon ? null : initials(e.name)}</EntryPiece>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2">
            <span className="truncate font-bold">{e.name}</span>
            <PlayMarks marks={marks} />
            {tag && e.categories[tag] && <span className="rounded-full bg-card-2 px-2 text-[11px] font-bold">{tagText(e.categories[tag])}</span>}
          </span>
          <span className="truncate text-sm text-muted">{sub}{routes && <>{sub && ' · '}<Lock size={11} strokeWidth={2.5} className="inline align-[-1px]" aria-label="Only on" /> {routes}</>}</span>
        </span>
      </EntryAnchor>
    </li>
  );
}
