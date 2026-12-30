'use client';

// Pieces every Block uses: what it gets from its page, which entries the player can see,
// the note about hidden ones, the details panel, and filter chips. Kept apart from
// Blocks.tsx so Blocks that live in their own files (Characters) can use them too.

import type { Roster } from '@/lib/planner';
import type { QPage } from '@/components/questions/Questions';
import { createContext, useContext, useEffect, useMemo } from 'react';
import type { Block, Entry, Page, Route, Tint } from '@/data/pages';
import { type Mention } from '@/data/pages/links';
import { entrySharePath } from '@/components/shareVersions';
import { EntryPanel, type RouteOption } from './EntryPanel';
import { onRoute, rememberEntry, textIn, useOpenEntry } from './entries';
import { clearKey } from './MapBlock';
import { TINT } from './tint';
import { KeptMiss } from '@/components/Kept';
import type { KeptFilter } from '@/lib/kept';
import type { SheetBlock, SheetsHome } from '@/lib/player-sheets';
import { rank } from '@/lib/search';

/** What every Block needs from the page around it. */
export interface BlockContext {
  gameId: string;
  page: Page;
  pageTitle: string;
  tint: Tint;
  route: Route | 'all';
  routes: RouteOption[];
  spoilers: boolean;
  /** Reveal spoilers. Inside a Block this means just that Block. */
  onShowSpoilers: () => void;
  /** Reveal spoilers on every Page (the app-wide switch). */
  onShowAllSpoilers?: () => void;
  /** For map Blocks: other entries that mention each region or place (lowercase name). */
  mentions?: Record<string, Mention[]>;
  /** For Planner Blocks: the roster each one picks from, which lives on another Page (src/lib/planner.ts). */
  rosters?: Record<string, Roster>;
  /** For Planner Blocks: the game's Blocks a sheet can be made from (src/lib/player-sheets.ts). */
  sheetBlocks?: SheetBlock[];
  /** Where the game keeps players' sheets, if it does: "Compare these" on any Block opens one there. */
  sheetsHome?: SheetsHome;
  /** The Workshop's preview of a Sheets Block: a made-up sheet, never the player's own. */
  sampleSheet?: boolean;
  /** Picks a route in the Page's switcher (a Planner's runs, when All is picked). */
  onPickRoute?: (route: Route) => void;
  /** The route picked, as a filter that can be cleared (src/lib/kept.ts); null at All, or where nothing differs by route. */
  kept?: KeptFilter<{ routes?: Route[] }> | null;
  /** Every Page in the game, for "Ask the village" and saying which Page a found entry is on. */
  pages?: QPage[];
}

/**
 * A Block's search lives in its header, as a magnifying glass that opens into a box (Matt,
 * 2026-11-29: no search bar taking up room all the time). The header owns the words typed; a
 * Block that can be searched says so with `useBlockSearch`, giving the box's hint, and filters
 * by what comes back. A Block that never calls it shows no magnifying glass.
 */
export interface BlockSearchState { query: string; setQuery: (q: string) => void; setHint: (hint: string | null) => void;
  /** Opens the header's box (an Items section's own search icon uses it). */
  open?: () => void }
export const BlockSearchContext = createContext<BlockSearchState | null>(null);

/** Turns on the header's search with this hint (null turns it off for now) and returns what's typed. */
export function useBlockSearch(hint: string | null): [string, (q: string) => void] {
  const s = useContext(BlockSearchContext);
  const setHint = s?.setHint;
  useEffect(() => {
    if (!setHint) return;
    setHint(hint);
    return () => setHint(null);
  }, [setHint, hint]);
  return [s?.query ?? '', s?.setQuery ?? (() => {})];
}

/** Opens the Block header's search box, where the Block has one. */
export const useOpenBlockSearch = () => useContext(BlockSearchContext)?.open;

/** Entries the player can see: on their route, and no spoilers unless they asked. `out` is what their route leaves out. */
export function useVisible(block: Block, ctx: BlockContext) {
  return useMemo(() => {
    const routed = block.byRoute ? block.entries.filter((e) => onRoute(e, ctx.route)) : block.entries;
    const shown = ctx.spoilers ? routed : routed.filter((e) => !e.spoiler);
    return { shown, out: routed === block.entries ? [] : block.entries.filter((e) => !onRoute(e, ctx.route)), spoilers: routed.length - shown.length };
  }, [block, ctx.route, ctx.spoilers]);
}

/** What the route leaves out of a search, best match first ([] while nothing's typed). `also` is a filter of the Block's own. */
export function searchOut(out: Entry[], query: string, block: Block, ctx: BlockContext, also: (e: Entry) => boolean = () => true) {
  return query.trim() && out.length ? rank(out.filter(also), query, textIn(block, ctx.spoilers)) : [];
}

/** What the picked route leaves out, and one tap to show every route. `nothing`: what was searched, when nothing was found. */
export function RouteMiss({ out, ctx, nothing }: { out: Entry[]; ctx: BlockContext; nothing?: string }) {
  return ctx.kept ? <KeptMiss out={out} filters={[ctx.kept]} secret={(e) => Boolean(e.spoiler) && !ctx.spoilers} nothing={nothing?.trim()} /> : null;
}

/** Under a Block's list: what the route leaves out (a search says it above its results instead), and hidden spoilers. */
export function HiddenNote({ out, spoilers, ctx, searching = false }: { out: Entry[]; spoilers: number; ctx: BlockContext; searching?: boolean }) {
  return (
    <>
      {!searching && <RouteMiss out={out} ctx={ctx} />}
      {spoilers > 0 && (
        <p className="mt-3 text-sm text-muted">
          {spoilers} hidden as spoilers. <button data-capture-hide onClick={ctx.onShowSpoilers} className="font-bold text-leaf underline underline-offset-2">Show them</button>
          {ctx.onShowAllSpoilers && <span data-capture-hide> · <button onClick={ctx.onShowAllSpoilers} className="font-bold text-muted underline underline-offset-2 hover:text-ink">Show spoilers everywhere</button></span>}
        </p>
      )}
    </>
  );
}

/** What each Block is listing right now, after its filters and search: for "Compare these" in its header (SheetButton). */
const listed = new Map<string, string[]>();
export const listedNow = (block: string) => listed.get(block);

/** The details panel for whichever of this Block's entries is open. */
export function OpenPanel({ block, list, ctx }: { block: Block; list: Entry[]; ctx: BlockContext }) {
  const { open, set, close } = useOpenEntry();
  useEffect(() => { listed.set(block.id, list.flatMap((e) => (e.ref?.card ? [e.ref.card] : []))); }, [block.id, list]);
  const [blockId, entryId] = open?.split('.') ?? [];
  const entry = blockId === block.id ? block.entries.find((e) => e.id === entryId) : undefined;

  useEffect(() => {
    if (entry) rememberEntry(ctx.gameId, { href: `${window.location.pathname}?e=${block.id}.${entry.id}`, name: entry.name, where: `${ctx.pageTitle} · ${block.title}` });
  }, [entry, block, ctx.gameId, ctx.pageTitle]);

  if (!entry) return null;
  return (
    <EntryPanel entry={entry} block={block} list={list} route={ctx.route} routes={ctx.routes} gameId={ctx.gameId} sharePath={entrySharePath(ctx.gameId, ctx.page, block, entry)} color={`var(--${ctx.tint})`}
      place={block.look === 'map' ? { clearKey: clearKey(block, entry), here: ctx.mentions?.[entry.name.toLowerCase()] ?? [] } : undefined}
      onGo={(e) => set(`${block.id}.${e.id}`, 'replace')} onClose={close} />
  );
}

export function FilterChip({ on, tint, onClick, children }: { on: boolean; tint: Tint; onClick: () => void; children: React.ReactNode }) {
  const t = TINT[tint];
  return (
    <button onClick={onClick} aria-pressed={on}
      className={'shrink-0 rounded-full px-2.5 py-1 text-sm font-bold ring-1 ' + (on ? `${t.solid} ${t.ring} text-white` : 'bg-card ring-line hover:ring-ink')}>
      {children}
    </button>
  );
}

