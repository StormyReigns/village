'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { byDeadline, choiceOptions, helpsWho } from '@/lib/deadline';
import { Ring } from './Ring';
import { planKey } from '@/lib/planner';
import { usePartyIndex } from '@/components/planner/PartyMark';
import Link from 'next/link';
import { Check, ChevronDown, ChevronRight, Hourglass, Plus, Search, Sparkles, X } from 'lucide-react';
import type { Block, Entry, Route } from '@/data/pages';
import { sharePath } from '@/data/pages/links';
import { ShareButton } from '@/components/ShareButton';
import { entrySharePath, useBlockVersion, useUpdatedSince } from '@/components/shareVersions';
import { withVersion } from '@/lib/share-version';
import { BlockIcon } from '@/components/Icon';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { ScrollRow } from '@/components/ScrollRow';
import { EntryIcon, Lines, symbolFor } from './EntryPanel';
import { initials, onRoute, textIn, tintFor, useOpenEntry, useTicks } from './entries';
import { closest, rank } from '@/lib/search';
import { feedbackHref } from '@/lib/forum';
import { useVillager } from '@/components/useVillager';
import { useGame } from '@/components/GamesProvider';
import { MyMap } from '@/components/world/MyMap';
import { loadShelves } from '@/components/world/map-things';
import { RichText } from './TextLinks';
import { RegionMap, RegionSheet, regionsOf, type Region } from './MapBlock';
import { TINT } from './tint';
import { StatTable, statSort } from './StatTable';
import { Characters } from './Characters';
import { Items } from './Items';
import { Classes } from './Classes';
import { Guides } from './Guides';
import { TierList } from '@/components/tiers/TierList';
import { Planner } from '@/components/planner/Planner';
import { SheetButton } from '@/components/sheets/SheetButton';
import { BlockSearchContext, FilterChip, HiddenNote, OpenPanel, RouteMiss, searchOut, useBlockSearch, useVisible, type BlockContext } from './blockParts';

export type { BlockContext } from './blockParts';
import { byStat } from '@/lib/stats';
import { DEADLINE, extraFields, groupField, rowFields } from '@/lib/fields';
import { dayOf, nextText, startsOver, tickKey } from '@/lib/starts-over';
import { usePeriod } from './usePeriod';
import { FieldChips, FieldLines, FieldPictures, LeftChip, groupsBy, hasDeadlines } from './ListFields';
import { CollectBoard } from './CollectBoard';
import { useCollectFilters } from './collectFilters';
import { KeptChips, KeptMiss } from '@/components/Kept';
import { listOrder, showsBoard } from '@/lib/collect';
import { sift } from '@/lib/kept';
import { useViewSetting } from '@/components/useViewSetting';
import { ViewSelect } from '@/components/ViewSelect';
import { useFixSheet } from '@/components/fix/FixSheet';
import { FixButton } from './FixButton';
import { GhostBody, GhostMark, useGhostView } from './Ghost';
import { Talk } from './Talk';
import { BuiltByLine, useGameCredits } from '@/components/BuilderName';

export function BlockView({ block, ctx: page }: { block: Block; ctx: BlockContext }) {
  const Cmp = { collection: Collection, timeline: Timeline, checklist: Checklist, guide: Guides, characters: Characters, items: Items, classes: Classes, tierlist: TierList, planner: Planner }[block.type];
  const t = TINT[page.tint];
  // "Show them" under a Block reveals that Block's spoilers only; the Page's switch does them all.
  const [revealed, setRevealed] = useState(false);
  const ctx: BlockContext = useMemo(() => ({
    ...page, spoilers: page.spoilers || revealed, onShowSpoilers: () => setRevealed(true), onShowAllSpoilers: page.onShowSpoilers,
  }), [page, revealed]);
  // An intro that asks you to pick a Flame Lord is done once you have.
  const intro = block.intro && !(block.byRoute && ctx.route !== 'all' && /^pick your/i.test(block.intro)) ? block.intro : null;
  // A guide open in its Guides Block has its own chat, pencil and share: the Block's tools
  // step aside so there's one share button and the guide starts higher.
  const { open } = useOpenEntry();
  const reading = block.type === 'guide' && Boolean(open?.startsWith(`${block.id}.`));
  // My map (docs/blocks/world.md): in a game that has it on, the Page's first map can be swapped for the player's own. It opens on the
  // community's, or on theirs while the community's has nothing on it. Its pins' names are fetched ahead, so the swap is instant.
  const hasMine = Boolean(useGame(ctx.gameId)?.myMap) && block.look === 'map' && ctx.page.blocks.find((b) => b.look === 'map')?.id === block.id;
  const [whose, setWhose] = useViewSetting<'all' | 'mine'>(`${ctx.gameId}:${block.id}:whose`, block.entries.length ? 'all' : 'mine');
  const mine = hasMine && whose === 'mine';
  useEffect(() => { if (hasMine) loadShelves(ctx.gameId); }, [hasMine, ctx.gameId]);
  // The same header on every Block (Matt, 2026-11-29): the name, then Search, Download, Share and Add.
  // Search shows where the Block can be searched (useBlockSearch). Download only where there are rows to
  // put in a sheet (not Guides, Tier lists or Planners). Add only where entries are added (Tier lists
  // and Planners are made from another Block's). Share always.
  const [query, setQuery] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  // Share links carry the content version, so a share after an edit gets a fresh preview card; a
  // link from before the latest change says so (docs/blocks/discord.md).
  const version = useBlockVersion(ctx.gameId, block);
  const updatedSince = useUpdatedSince(ctx.gameId, ctx.page, block, version);
  const [searching, setSearching] = useState(false);
  const search = useMemo(() => ({ query: hint ? query : '', setQuery, setHint, open: () => setSearching(true) }), [query, hint]);
  const boxOpen = Boolean(hint) && (searching || query !== '');
  const closeSearch = () => { setQuery(''); setSearching(false); };
  const sheet = block.entries.length > 0 && block.type !== 'guide' && block.type !== 'tierlist' && block.type !== 'planner';
  const add = block.type !== 'tierlist' && block.type !== 'planner';
  // Who built this Block: everyone whose change to it reached the app, the latest first (docs/rewards.md).
  const builtBy = useGameCredits(ctx.gameId)?.blocks[block.id] ?? [];
  // "+" opens a sheet over the app to add something, and comes back here when sent (src/components/fix/FixSheet.tsx).
  // Its name is what's held for its menu.
  const head = useRef<HTMLDivElement>(null);
  const adding = useFixSheet({ gameId: ctx.gameId, blockId: block.id, routes: ctx.routes });
  return (
    <section id={block.id} data-capture onClickCapture={adding.onClickCapture} aria-labelledby={`${block.id}-title`} className="app-block min-w-0 scroll-mt-24 rounded-[1.25rem] p-4 sm:p-5" style={{ '--tint': `var(--${ctx.tint})` } as React.CSSProperties}>
      {/* One slim row: the Block's name and its tools. Its intro is read out but not shown, to keep
          the entries near the top. While searching, the box takes the name's place. */}
      <div ref={head} data-block-head className="flex items-center gap-1 sm:gap-2">
        <BlockIcon name={block.icon} size={18} className={`shrink-0 ${t.text}`} />
        <div className={boxOpen ? 'sr-only' : 'ml-1 min-w-0 flex-1 sm:ml-0'}>
          <h2 id={`${block.id}-title`} className="truncate font-display text-lg leading-tight">{block.title}</h2>
          {intro && <p className="sr-only">{intro}</p>}
        </div>
        {boxOpen && (
          <label data-capture-hide className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-card-2 pl-3 pr-1 ring-1 ring-line focus-within:ring-2 focus-within:ring-sky">
            <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
            <input type="search" autoFocus enterKeyHint="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') closeSearch(); }} placeholder={hint ?? ''} aria-label={`Search ${block.title}`}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
            <button type="button" onClick={closeSearch} aria-label="Close search" className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
              <X size={14} aria-hidden="true" />
            </button>
          </label>
        )}
        {hint && !boxOpen && !reading && !mine && (
          <span data-capture-hide className="contents"><Tip text={`Search ${block.title}`} className="shrink-0">
            <button type="button" onClick={() => setSearching(true)} aria-label={`Search ${block.title}`}
              className="grid size-8 place-items-center rounded-full text-muted ring-1 ring-line transition hover:text-ink hover:ring-ink">
              <Search size={15} aria-hidden="true" />
            </button>
          </Tip></span>
        )}
        {/* Download as a spreadsheet (docs/blocks/spreadsheets.md). */}
        {sheet && !reading && !mine && <SheetButton block={block} ctx={ctx} />}
        {/* Its chat, and the menu held for. */}
        {!reading && !boxOpen && !mine && <Talk gameId={ctx.gameId} block={block} routes={ctx.routes} host={head} />}
        {!reading && !mine && <ShareButton path={withVersion(sharePath(ctx.gameId, ctx.page, block), version)} title={`${block.title} · ${ctx.pageTitle}`} what="Block" tint={ctx.tint}
          feedback={feedbackHref(ctx.gameId, ctx.page.id, block.id)} />}
        {add && !reading && !mine && (
          <span data-capture-hide className="contents"><Tip text={`Know something missing from ${block.title}? Add it`} className="shrink-0">
            <Link data-tool="add" href={`/g/${ctx.gameId}/workshop?add=${block.id}`} aria-label={`Add to ${block.title}`}
              className="btn-add inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-bold">
              <Plus size={15} strokeWidth={2.5} aria-hidden="true" /><span className="hidden sm:inline">Add</span>
            </Link>
          </Tip></span>
        )}
      </div>
      {!reading && !mine && <BuiltByLine people={builtBy} className="mt-1.5" />}
      {adding.note && <div className="mt-3">{adding.note}</div>}
      {adding.sheet}
      {updatedSince && <p role="status" className="mt-1 text-xs font-bold text-muted">Updated since this link was shared</p>}
      {hasMine && (
        <div data-capture-hide role="group" aria-label="Whose map" className="mt-3 flex w-fit rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
          {([['all', 'Community map'], ['mine', 'My map']] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => setWhose(v)} aria-pressed={whose === v}
              className={'rounded-full px-3 py-1.5 ' + (whose === v ? 'bg-card text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>{label}</button>
          ))}
        </div>
      )}
      {/* A Tier list has no entries of its own: it ranks another Block's. A Planner picks from one. */}
      {mine ? <MyMap block={block} ctx={ctx} /> : block.entries.length === 0 && block.type !== 'tierlist' && block.type !== 'planner' ? (
        <div className="mt-4 grid justify-items-center gap-2 rounded-2xl bg-card-2 px-4 py-8 text-center">
          <span className={`grid size-12 place-items-center rounded-full ${t.soft} ${t.text}`}><Sparkles size={20} aria-hidden="true" /></span>
          <p className="font-display text-lg">Nothing here yet</p>
          <p className="max-w-xs text-sm text-muted">Know something that belongs here? Add the first one.</p>
          <Link href={`/g/${ctx.gameId}/workshop?add=${block.id}`} className="btn-add mt-1 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold">
            <Plus size={15} strokeWidth={2.5} aria-hidden="true" /> Add the first one
          </Link>
        </div>
      ) : <BlockSearchContext.Provider value={search}><Cmp block={block} ctx={ctx} /></BlockSearchContext.Provider>}
    </section>
  );
}

// ------------------------------------------------------------------ Collection

const num = (s?: string) => Number(/\d+/.exec(s ?? '')?.[0] ?? Infinity);

/** When a Block's search finds nothing: an example, close names, and any spoilers that matched. */
function NothingFound({ query, shown, block, ctx, onOpen }: {
  query: string; shown: Entry[]; block: Block; ctx: BlockContext; onOpen: (e: Entry) => void;
}) {
  if (!query.trim()) return <p className="mt-6 text-center text-sm text-muted">Nothing here with that filter.</p>;
  const near = closest(shown, query, textIn(block, ctx.spoilers));
  const hidden = ctx.spoilers ? [] : rank(block.entries.filter((e) => e.spoiler && onRoute(e, ctx.route)), query, textIn(block, ctx.spoilers));
  return (
    <div className="mt-6 grid justify-items-center gap-2 text-center text-sm text-muted">
      <p>Nothing matches “{query.trim()}”.{shown[0] && <> Try just a name, like <span className="font-bold text-ink">{shown[0].name}</span>.</>}</p>
      {near.length > 0 && (
        <p className="flex flex-wrap items-center justify-center gap-1.5">
          Did you mean
          {near.map((e) => (
            <button key={e.id} type="button" onClick={() => onOpen(e)} className="rounded-full bg-card-2 px-2.5 py-1 font-bold text-ink ring-1 ring-line hover:ring-ink">{e.name}</button>
          ))}
          ?
        </p>
      )}
      {hidden.length > 0 && (
        <p>
          {hidden.length === 1 ? 'A hidden spoiler matches.' : `${hidden.length} hidden spoilers match.`}{' '}
          <button type="button" onClick={ctx.onShowSpoilers} className="font-bold text-leaf underline">Show spoilers</button>
        </p>
      )}
    </div>
  );
}

function Collection({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown, out, spoilers } = useVisible(block, ctx);
  const [ticks, toggle] = useTicks(ctx.gameId);
  const recruited = shown.filter((e) => ticks.has(`recruited:${block.id}.${e.id}`)).length;
  const { set } = useOpenEntry();
  const [query] = useBlockSearch(`Search ${block.title.toLowerCase()}`);
  // View settings: the default on every visit (useViewSetting).
  const [sort, setSort, sortMeta] = useViewSetting<string>(`${ctx.gameId}:${block.id}:sort`, block.statName ? 'stat' : 'az');
  const [pick, setPick] = useViewSetting<string | null>(`${ctx.gameId}:${block.id}:pick`, null);
  const filter = block.filters?.[0];
  // The map look shows region tiles; searching (or "List") shows the places as rows.
  const isMap = block.look === 'map';
  const [asList, setAsList] = useViewSetting<boolean>(`${ctx.gameId}:${block.id}:as-list`, false);
  const [region, setRegion] = useState<Region | null>(null);
  const look = isMap ? 'rows' : block.look ?? 'slots';
  const t = TINT[ctx.tint];
  const color = `var(--${ctx.tint})`; // entries are pieces in their Page's color

  const values = useMemo(() => {
    if (!filter) return [];
    const counts = new Map<string, number>();
    for (const e of shown) counts.set(e.categories[filter], (counts.get(e.categories[filter]) ?? 0) + 1);
    return [...counts.entries()];
  }, [shown, filter]);

  const list = useMemo(() => {
    const found = shown.filter((e) => !pick || !filter || e.categories[filter] === pick);
    // While searching, the best matches come first.
    if (query.trim()) return rank(found, query, textIn(block, ctx.spoilers));
    const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
    if (sort === 'za') return found.sort((a, b) => byName(b, a));
    const def = block.stats?.find((d) => sort.startsWith(statSort(d.key)));
    if (def) return found.sort((a, b) => byStat(def, sort.endsWith(':worst'))(a, b) || byName(a, b));
    if (sort === 'stat') return found.sort((a, b) => num(a.stat) - num(b.stat) || byName(a, b));
    if (sort === 'group' && filter) return found.sort((a, b) => a.categories[filter].localeCompare(b.categories[filter]) || byName(a, b));
    return found.sort(byName);
  }, [shown, pick, filter, query, sort, block, ctx.spoilers]);

  const missed = searchOut(out, query, block, ctx, (e) => !pick || !filter || e.categories[filter] === pick);

  const mine = (e: Entry) => (ctx.route !== 'all' ? e.perRoute?.[ctx.route]?.[0]?.text : undefined);
  const groups = sort === 'group' && filter
    ? list.reduce<[string, Entry[]][]>((g, e) => {
        const v = e.categories[filter];
        if (g.at(-1)?.[0] === v) g.at(-1)![1].push(e); else g.push([v, [e]]);
        return g;
      }, [])
    : [['', list] as [string, Entry[]]];
  const openIt = (e: Entry) => set(`${block.id}.${e.id}`);

  return (
    <>
      {block.entries.length > 8 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {isMap && (
            <div role="group" aria-label="Show as" className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
              {([[false, 'Map'], [true, 'List']] as const).map(([v, label]) => (
                <button key={label} type="button" onClick={() => setAsList(v)} aria-pressed={asList === v}
                  className={'rounded-full px-3 py-1.5 ' + (asList === v ? 'bg-card text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>{label}</button>
              ))}
            </div>
          )}
          <ViewSelect value={sort} onChange={setSort} meta={sortMeta} label="Sort" chip="Sorted by" options={[
            ...(block.statName ? [{ value: 'stat', label: `By ${block.statName.toLowerCase()}` }] : []),
            ...(block.stats ?? []).map((d) => ({ value: statSort(d.key), label: `Best ${d.label.toLowerCase()}` })),
            ...(sort.endsWith(':worst') ? [{ value: sort, label: 'Worst first' }] : []),
            { value: 'az', label: 'A to Z' }, { value: 'za', label: 'Z to A' },
            ...(filter ? [{ value: 'group', label: `By ${filter.toLowerCase()}` }] : [])]} />
        </div>
      )}
      {(block.look ?? 'slots') === 'portraits' && (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <span className="rounded-full bg-leaf-soft px-2.5 py-0.5 font-bold text-leaf">Recruited {recruited} / {shown.length}</span>
          <span className="text-muted">Tap the corner of a card once they join you.</span>
        </p>
      )}
      {values.length > 1 && !(isMap && !asList && !query.trim()) && (
        <ScrollRow className="-mx-1 mt-2 flex gap-1.5 px-1 py-1" role="group" label={`Filter by ${filter}`}>
          <FilterChip on={!pick} tint={ctx.tint} onClick={() => setPick(null)}>All · {shown.length}</FilterChip>
          {values.map(([v, n]) => <FilterChip key={v} on={pick === v} tint={ctx.tint} onClick={() => setPick(pick === v ? null : v)}>{v} · {n}</FilterChip>)}
        </ScrollRow>
      )}

      {missed.length > 0 && <RouteMiss out={missed} ctx={ctx} nothing={list.length ? undefined : query} />}
      {isMap && !asList && !query.trim() ? (
        <RegionMap block={block} ctx={ctx} regions={regionsOf(block, shown)} onOpen={setRegion} onOpenPlace={openIt} />
      ) : list.length === 0 ? missed.length === 0 && (
        <NothingFound query={query} shown={shown} block={block} ctx={ctx} onOpen={openIt} />
      ) : groups.map(([g, es]) => (
        <div key={g || 'all'} className="mt-4">
          {g && <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{g}</h3>}
          {look === 'portraits' && (
            <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {es.map((e) => (
                <li key={e.id}>
                  <Portrait e={e} color={color} symbol={symbolFor(e, block)} note={mine(e) ?? (filter ? e.categories[filter] : undefined)} strong={Boolean(mine(e))} onOpen={() => openIt(e)}
                    recruited={ticks.has(`recruited:${block.id}.${e.id}`)} onRecruit={() => toggle(`recruited:${block.id}.${e.id}`)} />
                </li>
              ))}
            </ul>
          )}
          {look === 'slots' && (
            <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-5 xl:grid-cols-7">
              {es.map((e) => <li key={e.id}><Slot e={e} color={color} symbol={symbolFor(e, block)} filter={filter} onOpen={() => openIt(e)} /></li>)}
            </ul>
          )}
          {look === 'table' && <StatTable block={block} entries={es} among={shown} sort={sort} onSort={setSort} onOpen={openIt} filter={filter} color={color} />}
          {look === 'rows' && (
            <ul className="grid gap-2">
              {es.map((e) => (
                <li key={e.id}>
                  <button onClick={() => openIt(e)} className="flex w-full items-center gap-3 rounded-2xl bg-card-2 p-2.5 text-left ring-1 ring-line hover:ring-2 hover:ring-[var(--line)] hover:bg-card">
                    <EntryIcon entry={e} block={block} size="sm" color={color} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold leading-tight">{e.name}</span>
                      {e.description && <span className="line-clamp-1 text-sm text-muted">{e.description}</span>}
                    </span>
                    {e.stat && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${t.soft} ${t.text}`}>{e.stat}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} searching={query.trim() !== ''} />
      <OpenPanel block={block} list={list} ctx={ctx} />
      {region && <RegionSheet region={region} block={block} ctx={ctx} onClose={() => setRegion(null)} onOpenPlace={(e) => { setRegion(null); openIt(e); }} />}
    </>
  );
}

/** What goes in a tile's piece: its picture, else its group's symbol, else initials. */
function PieceMark({ e, symbol }: { e: Entry; symbol?: string }) {
  if (e.icon) return null;
  return symbol ? <BlockIcon name={symbol} size="1.5em" strokeWidth={2.4} /> : <>{initials(e.name)}</>;
}

/** A character: their piece with the name and a note underneath; the recruited tick sits beside the name. */
function Portrait({ e, color, symbol, note, strong, onOpen, recruited, onRecruit }: {
  e: Entry; color: string; symbol?: string; note?: string; strong: boolean; onOpen: () => void; recruited?: boolean; onRecruit?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <button onClick={onOpen} aria-label={e.name} className="group w-full">
        <Piece size="fill" color={color} image={e.icon} frame={e.iconFrame} className="transition-transform group-hover:-translate-y-0.5"><PieceMark e={e} symbol={symbol} /></Piece>
      </button>
      <span className="flex w-full items-center justify-center gap-1">
        {onRecruit && (
          <button type="button" onClick={onRecruit} role="checkbox" aria-checked={recruited} aria-label={`Recruited: ${e.name}`}
            className={'grid size-5 shrink-0 place-items-center rounded-full ring-1 transition ' + (recruited ? 'bg-leaf text-white ring-leaf' : 'bg-card text-muted ring-line hover:text-ink hover:ring-ink')}>
            <Check size={12} strokeWidth={3} aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onOpen} className="min-w-0 truncate text-sm font-bold">{e.name}</button>
      </span>
      {note && <span className={'-mt-1 w-full truncate text-[11px] leading-tight ' + (strong ? 'font-bold text-leaf' : 'text-muted')}>{note}</span>}
    </div>
  );
}

/** An item: its piece (picture, symbol or initials) with the name and its type underneath. */
function Slot({ e, color, symbol, filter, onOpen }: { e: Entry; color: string; symbol?: string; filter?: string; onOpen: () => void }) {
  const kind = filter ? e.categories[filter] : undefined;
  return (
    <button onClick={onOpen} className="group flex w-full flex-col items-center gap-1 text-center">
      <Piece size="fill" color={color} image={e.icon} frame={e.iconFrame} className="transition-transform group-hover:-translate-y-0.5"><PieceMark e={e} symbol={symbol} /></Piece>
      <span className="line-clamp-2 text-xs font-bold leading-tight">{e.name}</span>
      {kind && <span className="-mt-0.5 text-[11px] leading-tight text-muted">{kind}</span>}
    </button>
  );
}

// ------------------------------------------------------------------ Timeline

/** The story as a path of chapter cards. */
function Timeline({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown, out, spoilers } = useVisible(block, ctx);
  const [query] = useBlockSearch(`Search ${block.title.toLowerCase()}`);
  // Searching keeps the story's order, showing only the chapters that match.
  const found = query.trim() ? rank(shown, query, textIn(block, ctx.spoilers)) : shown;
  const steps = [...found].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  const missed = searchOut(out, query, block, ctx);
  const name = (r: Route) => ctx.routes.find((o) => o.key === r)?.label ?? r;
  const t = TINT[ctx.tint];
  // Fields from Set up (Boss, You get...): short lines under the title. None until a Builder sets them up.
  const extra = extraFields(block);
  return (
    <>
      {missed.length > 0 && <RouteMiss out={missed} ctx={ctx} nothing={steps.length ? undefined : query} />}
      <ol className="relative mt-5 grid gap-4 pl-12">
        <span className={`absolute bottom-6 left-[1.2rem] top-6 w-1 rounded-full ${t.soft}`} aria-hidden="true" />
        {steps.map((e) => <TimelineRow key={e.id} e={e} block={block} ctx={ctx} extra={extra} name={name} />)}
      </ol>
      {!steps.length && !missed.length && query.trim() && <p className="mt-3 text-center text-sm text-muted">Nothing matches “{query.trim()}”.</p>}
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} searching={query.trim() !== ''} />
    </>
  );
}

// ------------------------------------------------------------------ Checklist


/** A choose-one last chance: each option, what it gives, and who in your party it helps (review, 2026-11-20). */
/**
 * One step of a Timeline. Its Fix turns the row itself into the editor (Build 17), and its waiting updates show as
 * ghosts like any card's (Ghost.tsx): the title and words are marked, anything else is listed above them.
 */
function TimelineRow({ e, block, ctx, extra, name }: { e: Entry; block: Block; ctx: BlockContext; extra: ReturnType<typeof extraFields>; name: (r: Route) => string }) {
  const t = TINT[ctx.tint];
  const box = useRef<HTMLElement>(null);
  const focus = useRef<(id: string) => void>(() => {});
  const fix = useFixSheet({ gameId: ctx.gameId, blockId: block.id, entryId: e.id, routes: ctx.routes, card: { path: `${block.title} › ${e.name}` }, onPosted: (id) => focus.current(id) });
  const ghost = useGhostView({ gameId: ctx.gameId, block, entry: e, routes: ctx.routes, host: box, onEdit: (g) => fix.openReplace(g.draft.id, g.draft.content) });
  const focusDraft = ghost.focusDraft;
  useEffect(() => { focus.current = focusDraft; });
  const { open: ghostOpen, onKey: ghostKey } = ghost;
  useEffect(() => {
    if (!ghostOpen) return;
    const onKey = (k: KeyboardEvent) => { if (ghostKey(k)) k.preventDefault(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ghostOpen, ghostKey]);
  const c = ghost.content;
  const [part, title] = c.name.includes(': ') ? c.name.split(/: (.*)/) : ['', c.name];
  const piece = <span className="absolute -left-12 top-3"><Piece size={44} color={`var(--${ctx.tint})`}>{c.order === 0 ? '★' : c.order}</Piece></span>;
  if (fix.editing) return <li id={`${block.id}-${e.id}`} className="relative scroll-mt-24">{piece}{fix.editor}</li>;
  return (
    <li id={`${block.id}-${e.id}`} className="relative scroll-mt-24" onClickCapture={fix.onClickCapture}>
      {piece}
      {ghost.cue}
      <article ref={box} data-capture {...ghost.swipe} className={'group relative rounded-2xl bg-card-2 p-4 ring-1 ring-line ' + (ghostOpen ? 'mt-4 touch-pan-y pt-7' : '')}>
        {ghost.bar}
        {ghost.head}
        {ghost.wrap(
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {part && <p className={`text-xs font-bold uppercase tracking-wide ${t.text}`}>{part}</p>}
                <h3 className="flex flex-wrap items-center gap-2 font-display text-xl leading-tight">
                  <GhostMark k="name" inline><GhostBody inline>{title}</GhostBody></GhostMark>
                  {c.routes?.length ? <span className={'rounded-full px-2 py-0.5 font-sans text-xs font-bold ' + tintFor(c.routes[0])}>{c.routes.map(name).join(', ')}</span> : null}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {ghost.talk}
                <FixButton href={`/g/${ctx.gameId}/workshop?fix=${block.id}.${e.id}`} editable={ghostOpen} />
                <ShareButton path={entrySharePath(ctx.gameId, ctx.page, block, e)} title={e.name} what="entry" tint={ctx.tint} quiet />
              </div>
            </div>
            <FieldLines entry={c} fields={extra} route={ctx.route} />
            {c.description && <GhostMark k="description"><div className="mt-1.5 leading-relaxed"><GhostBody><Lines text={c.description} /></GhostBody></div></GhostMark>}
            <FieldPictures entry={c} fields={extra} route={ctx.route} title={block.title} />
          </>,
        )}
      </article>
      {fix.note && <div className="mt-2">{fix.note}</div>}
    </li>
  );
}

function Options({ e, bands, items }: { e: Entry; bands?: Record<string, string[]>; items?: Record<string, string[]> }) {
  const opts = choiceOptions(e.description);
  if (!opts.length) return null;
  return (
    <div className="mt-2 text-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">Pick one</p>
      <ul className="mt-1 grid gap-1">
        {opts.map((o) => {
          const who = helpsWho(o.gives, bands, items);
          return (
            <li key={o.name} className="rounded-lg bg-card px-2 py-1 ring-1 ring-line">
              <span className="font-bold">{o.name}</span> <span className="text-muted">gives</span> <RichText text={o.gives} />
              {who.length > 0 && <span className="block text-xs font-bold text-ink">Helps {who.join(', ')} in your party</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Checklist({ block, ctx }: { block: Block; ctx: BlockContext }) {
  const { shown: visible, out, spoilers } = useVisible(block, ctx);
  // Group by group, by the number on its rows (No. 1, 2, 3...), wherever a pasted sheet left them. A deadline still comes first.
  const shown = useMemo(() => listOrder(visible, block, hasDeadlines(block, DEADLINE)), [visible, block]);
  const [ticks, toggle] = useTicks(ctx.gameId);
  const me = useVillager();
  const [showDone, setShowDone] = useState(false);
  const { set } = useOpenEntry();
  // A list that starts over keeps its ticks by the day; before the device has said which day it is, nothing is ticked.
  const over = startsOver(block);
  const period = usePeriod(ctx.gameId, block);
  const key = (e: Entry) => tickKey(block.id, e.id, over ? period?.id ?? '' : undefined);
  // A box just ticked stays put for a moment, so the snap can play before it moves to Done.
  const [snapped, setSnapped] = useState<string | null>(null);
  // The last box ticked on, for the board's "what that did" bar.
  const [lastTick, setLastTick] = useState<{ key: string; at: number } | null>(null);
  const tickCount = useRef(0);
  // What "Start over now" cleared, so one tap by mistake can be taken back.
  const [cleared, setCleared] = useState<string[]>([]);
  const tick = (k: string) => {
    if (over && !period) return;
    setCleared([]);
    toggle(k);
    setSnapped(ticks.has(k) ? null : k);
    setLastTick(ticks.has(k) ? null : { key: k, at: ++tickCount.current });
    setTimeout(() => setSnapped((s) => (s === k ? null : s)), 700);
  };
  const t = TINT[ctx.tint];
  const deadline = (e: Entry) => {
    if (over) return undefined;
    if (ctx.route !== 'all') return e.perRoute?.[ctx.route]?.[0]?.text ?? e.sections.find((s) => s.label === 'Before')?.text;
    return e.sections.find((s) => s.label === 'Before')?.text ?? (e.perRoute ? 'Depends on your route. Pick one above.' : undefined);
  };
  // In the order the deadlines come, so "Next up" really is next (src/lib/deadline.ts). With All
  // picked, an entry whose deadline differs by route goes by its earliest one.
  // Searching narrows the lists below; the ring still counts everything.
  const [query] = useBlockSearch(`Search ${block.title.toLowerCase()}`);
  // Who and when and With what I have (the board's switches) hold while searching too: what they leave out is said, with a
  // tap to show it, like the route's.
  const can = useCollectFilters(block, ctx.gameId, ticks, ctx.route, over ? period?.id ?? '' : undefined);
  const kept = can.kept;
  const found = query.trim() ? sift(rank(shown, query, textIn(block, ctx.spoilers)), kept) : null;
  const matches = found && new Set(found.shown);
  const missed = searchOut(out, query, block, ctx);
  const ordered = (over ? shown : byDeadline(shown, ctx.route)).filter((e) => !matches || matches.has(e));
  // For a choose-one last chance: what each option gives, and who in your party it helps (this route's plan).
  const index = usePartyIndex(ctx.gameId);
  const here = ctx.route !== 'all' ? index?.byRoute[planKey(ctx.route)] : undefined;
  const todo = ordered.filter((e) => !ticks.has(key(e)) || key(e) === snapped);
  const done = ordered.filter((e) => ticks.has(key(e)) && key(e) !== snapped);
  // The ring and its words count the whole list, searching or not.
  const doneAll = shown.filter((e) => ticks.has(key(e)) && key(e) !== snapped).length;
  const todoAll = shown.length - doneAll;
  // For a player who moves the console's clock forward: today again, by hand. One tick stays on the day before, so the game's
  // home still knows the list is in use.
  const startOver = () => {
    if (!period) return;
    const was = shown.map(key).filter((k) => ticks.has(k));
    if (!was.length) return;
    const mark = tickKey(block.id, shown[0].id, period.before);
    if (!ticks.has(mark)) toggle(mark);
    was.forEach(toggle);
    setCleared(was);
    setSnapped(null);
  };
  const undoStart = cleared.length > 0 && period && cleared.every((k) => dayOf(k, block.id) === period.id) ? () => { cleared.forEach((k) => { if (!ticks.has(k)) toggle(k); }); setCleared([]); } : undefined;
  // Fields from Set up on each row (two at most), and groups by a place or tag when nothing has a deadline
  // ("Deku Tree · 1 of 3 left"). With no Set up, the list is as it always was.
  const chips = rowFields(block);
  const by = groupField(block);
  const groups = by && !hasDeadlines(block, DEADLINE) ? groupsBy(shown, by) : null;

  // On the board, found rows stay plain and solid: no strike-through, no fading.
  const row = (e: Entry, i: number, plain = false, note?: string) => {
    const on = ticks.has(key(e));
    const next = !on && i === 0 && !groups && !over;
    return (
      // The whole row opens the card: the name's button is stretched over it (after:), and what has a tap of its own (the tick
      // box, a part's link, a game word) sits above that.
      <li key={e.id} data-check-row className={'relative flex items-start gap-3 rounded-2xl p-3 ring-1 transition-shadow has-[[data-opens]:hover]:ring-ink ' + (next ? 'bg-signal/15 ring-signal' : 'bg-card-2 ring-line') + (on && !plain ? ' opacity-60' : '') + (note ? ' opacity-70' : '')}>
        <Tip text={on ? 'Done. Tap to untick' : 'Tick it once it\'s done'} className="z-10 shrink-0">
          <button onClick={() => tick(key(e))} role="checkbox" aria-checked={on} aria-label={`Done: ${e.name}`} className="shrink-0">
            {/* The tick box is a piece: solid with a check when done, the split outline when not. */}
            <Piece size={44} color={`var(--${ctx.tint})`} outline={!on} snap={on && key(e) === snapped}>{on ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : null}</Piece>
          </button>
        </Tip>
        {/* The deadline sits outside the button: its game words are buttons of their own. */}
        <div className="min-w-0 flex-1 [&_:is(a,button:not([data-opens]))]:relative [&_:is(a,button:not([data-opens]))]:z-10">
          <button data-opens onClick={() => set(`${block.id}.${e.id}`)} className="block w-full text-left after:absolute after:inset-0 after:rounded-2xl">
            {next && <span className="block text-[11px] font-bold uppercase tracking-wide text-ink">Next up</span>}
            <span className={'block font-bold leading-tight ' + (on && !plain ? 'line-through' : '')}>{e.name}</span>
          </button>
          {deadline(e) && !on && (
            <span className="mt-1 inline-flex items-start gap-1 rounded-lg bg-card px-2 py-0.5 text-sm ring-1 ring-line">
              <Hourglass size={13} className={`mt-1 shrink-0 ${t.text}`} aria-hidden="true" /> <span><RichText text={deadline(e)!.split('\n')[0]} /></span>
            </span>
          )}
          {chips.length > 0 && !on && <div className="flex flex-wrap gap-x-1.5"><FieldChips entry={e} fields={chips} route={ctx.route} tint={`var(--${ctx.tint})`} /></div>}
          {/* Said once: with its filter on, the note under the row says it. */}
          {can.leftNote(e) && !note?.includes(can.leftNote(e)) && <LeftChip text={can.leftNote(e)} />}
          {note && <span className="mt-1 block text-xs font-bold text-muted">{note}</span>}
          {!on && <Options e={e} bands={here?.bands} items={here?.items} />}
        </div>
        <ChevronRight size={18} className="shrink-0 self-center text-muted" aria-hidden="true" />
      </li>
    );
  };

  // A long grouped list is a board of tiles (docs/blocks/checklist.md, "The board"); searching shows rows.
  if (groups && !matches && showsBoard(block, shown.length, false)) return (
    <>
      {!me && <p className="mt-3 text-sm text-muted"><Link href={`/signin?next=${encodeURIComponent(`/g/${ctx.gameId}/${ctx.page.id}`)}`} className="font-bold text-leaf underline">Sign in</Link> to keep your ticks on every device.</p>}
      <CollectBoard block={block} ctx={ctx} shown={shown} ticks={ticks} snapped={snapped} lastTick={lastTick} can={can} row={(e, note) => row(e, -1, true, note)} />
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} searching={query.trim() !== ''} />
      <OpenPanel block={block} list={shown} ctx={ctx} />
    </>
  );

  return (
    <>
      <KeptChips filters={kept} className="mt-3" />
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-card-2 p-3">
        <Ring done={doneAll} total={shown.length} tint={ctx.tint} />
        <p className="text-sm">
          <span className="block font-bold">{todoAll ? `${todoAll} still to do${over ? (over.every === 'day' ? ' today' : ' this week') : ''}` : over ? `All done for ${over.every === 'day' ? 'today' : 'this week'}` : 'All done. Nothing missed!'}</span>
          {over && (
            <span className="block text-muted">
              {period ? nextText(over, period.next) : 'Starts over by itself'}
              {doneAll > 0 ? <>. <button data-capture-hide type="button" onClick={startOver} className="tap font-bold text-ink underline underline-offset-2">Start over now</button></>
                : undoStart && <>. <button data-capture-hide type="button" onClick={undoStart} className="tap font-bold text-ink underline underline-offset-2">Undo</button></>}
            </span>
          )}
          <span className="text-muted">
            {me ? over ? null : 'Tick things off as you go. Your ticks are saved to your account.' : <>{over ? '' : 'Tick things off as you go. '}<Link href={`/signin?next=${encodeURIComponent(`/g/${ctx.gameId}/${ctx.page.id}`)}`} className="font-bold text-leaf underline">Sign in</Link> to keep your ticks on every device.</>}
          </span>
        </p>
      </div>
      {found && <KeptMiss out={found.out} filters={kept} nothing={ordered.length ? undefined : query.trim()} />}
      {missed.length > 0 && <RouteMiss out={missed} ctx={ctx} nothing={ordered.length || found?.out.length ? undefined : query} />}
      {found && !ordered.length && !found.out.length && !missed.length && <p className="mt-3 text-center text-sm text-muted">Nothing matches “{query.trim()}”.</p>}
      {groups ? groups.map((g) => {
        if (matches && !g.items.some((e) => matches.has(e))) return null; // searching: only groups with a match
        const left = g.items.filter((e) => todo.includes(e));
        return (
          <section key={g.name} className="mt-4" aria-label={g.name}>
            <h3 className="flex items-baseline gap-2 px-1 text-sm">
              <span className="font-bold">{g.name}</span>
              <span className="text-muted">{left.length ? `${left.length} of ${g.items.length} left` : 'All done'}</span>
            </h3>
            {left.length > 0 && <ul className="mt-2 grid gap-2">{left.map((e) => row(e, -1))}</ul>}
          </section>
        );
      }) : <ul className="mt-3 grid gap-2">{todo.map((e, i) => row(e, i))}</ul>}
      {done.length > 0 && (
        <>
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-muted hover:text-ink">
            <ChevronDown size={16} className={showDone ? 'rotate-180' : ''} aria-hidden="true" /> Done · {done.length}
          </button>
          {showDone && <ul className="mt-2 grid gap-2">{done.map((e) => row(e, -1))}</ul>}
        </>
      )}
      <HiddenNote out={out} spoilers={spoilers} ctx={ctx} searching={query.trim() !== ''} />
      <OpenPanel block={block} list={shown} ctx={ctx} />
    </>
  );
}
