'use client';

// Pieces every Block uses: what it gets from its page, which entries the player can see,
// the note about hidden ones, the details panel, and filter chips. Kept apart from
// Blocks.tsx so Blocks that live in their own files (Characters) can use them too.

import type { Roster } from '@/lib/planner';
import type { QPage } from '@/components/questions/Questions';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Block, Entry, Page, Route, Tint } from '@/data/pages';
import { type Mention } from '@/data/pages/links';
import { entrySharePath } from '@/components/shareVersions';
import { EntryPanel, type RouteOption } from './EntryPanel';
import { onRoute, rememberEntry, tappedOpen, useOpenEntry } from './entries';
import { showEntry } from './find-entry';
import { clearKey } from './MapBlock';
import { TINT } from './tint';
import { KeptMiss } from '@/components/Kept';
import type { KeptFilter } from '@/lib/kept';
import type { SheetBlock, SheetsHome } from '@/lib/player-sheets';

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
  /** The game's word for a route ("Flame Lord"). */
  routeNoun?: string;
  /** On a phone, in the header of the Page's only Block: the spoiler switch, where the route has the row above. */
  headTool?: React.ReactNode;
  /** The route picked, as a filter that can be cleared (src/lib/kept.ts); null at All, or where nothing differs by route. */
  kept?: KeptFilter<{ routes?: Route[] }> | null;
  /** The Page's only Block, on the Page itself: its header doesn't repeat the name the Page's title gives (Build 63). */
  solo?: boolean;
  /** One of several Blocks on the Page itself: on a phone the row of Blocks above names the one in view and holds its tools
   *  (BlockChips in PageView.tsx), so the first Block has no header there and the others only their name (Build 71). */
  tabs?: boolean;
  /** Every Page in the game, for "Ask the village" and saying which Page a found entry is on. */
  pages?: QPage[];
}

/** Entries the player can see: on their route, and no spoilers unless they asked. `out` is what their route leaves out. */
export function useVisible(block: Block, ctx: BlockContext) {
  return useMemo(() => {
    const routed = block.byRoute ? block.entries.filter((e) => onRoute(e, ctx.route)) : block.entries;
    const shown = ctx.spoilers ? routed : routed.filter((e) => !e.spoiler);
    return { shown, out: routed === block.entries ? [] : block.entries.filter((e) => !onRoute(e, ctx.route)), spoilers: routed.length - shown.length };
  }, [block, ctx.route, ctx.spoilers]);
}

/** What the picked route leaves out, and one tap to show every route. `nothing`: what was searched, when nothing was found. */
export function RouteMiss({ out, ctx, nothing }: { out: Entry[]; ctx: BlockContext; nothing?: string }) {
  return ctx.kept ? <KeptMiss out={out} filters={[ctx.kept]} secret={(e) => Boolean(e.spoiler) && !ctx.spoilers} nothing={nothing?.trim()} /> : null;
}

/** Under a Block's list: what the route leaves out, and hidden spoilers. */
export function HiddenNote({ out, spoilers, ctx }: { out: Entry[]; spoilers: number; ctx: BlockContext }) {
  return (
    <>
      <RouteMiss out={out} ctx={ctx} />
      {spoilers > 0 && (
        <p className="mt-3 text-sm text-muted">
          {spoilers} hidden as spoilers. <button data-capture-hide onClick={ctx.onShowSpoilers} className="font-bold text-leaf underline underline-offset-2">Show them</button>
          {ctx.onShowAllSpoilers && <span data-capture-hide> · <button onClick={ctx.onShowAllSpoilers} className="font-bold text-muted underline underline-offset-2 hover:text-ink">Show spoilers everywhere</button></span>}
        </p>
      )}
    </>
  );
}

/** What each Block is listing right now, after its filters: for "Compare these" in its header (SheetButton). */
const listed = new Map<string, string[]>();
export const listedNow = (block: string) => listed.get(block);

/**
 * The details panel for whichever of this Block's entries is open. Come to by a link (shared, or from elsewhere in the app), closing it
 * leaves the player on the Page at that entry's row (Build 85); opened from its row, they're there already. `onLeave`: what closing a
 * linked one does instead of only closing it.
 */
export function OpenPanel({ block, list, ctx, onLeave }: { block: Block; list: Entry[]; ctx: BlockContext; onLeave?: (e: Entry) => void }) {
  const { open, set, close } = useOpenEntry();
  useEffect(() => { listed.set(block.id, list.flatMap((e) => (e.ref?.card ? [e.ref.card] : []))); }, [block.id, list]);
  const [blockId, entryId] = open?.split('.') ?? [];
  const entry = blockId === block.id ? block.entries.find((e) => e.id === entryId) : undefined;

  useEffect(() => {
    if (entry) rememberEntry(ctx.gameId, { href: `${window.location.pathname}?e=${block.id}.${entry.id}`, name: entry.name, where: `${ctx.pageTitle} · ${block.title}` });
  }, [entry, block, ctx.gameId, ctx.pageTitle]);

  // How it was come to, kept from when it opened: posting a fix or a chat over it changes the history's mark.
  const [came, setCame] = useState({ open: false, linked: false });
  if (came.open !== Boolean(entry)) setCame({ open: Boolean(entry), linked: Boolean(entry) && !tappedOpen() });
  const left = useRef<string | null>(null);
  const shut = () => {
    if (entry && came.linked) left.current = entry.id;
    if (entry && onLeave && came.linked && !tappedOpen()) onLeave(entry); else close();
  };
  // Before the Page is seen without the card, and after the card has let go of it.
  useLayoutEffect(() => {
    if (entry || !left.current) return;
    const id = left.current;
    left.current = null;
    showEntry(block.id, id, () => {});
  }, [entry, block.id]);

  if (!entry) return null;
  return (
    <EntryPanel entry={entry} block={block} list={list} route={ctx.route} routes={ctx.routes} gameId={ctx.gameId} sharePath={entrySharePath(ctx.gameId, ctx.page, block, entry)} color={`var(--${ctx.tint})`}
      place={block.look === 'map' ? { clearKey: clearKey(block, entry), here: ctx.mentions?.[entry.name.toLowerCase()] ?? [] } : undefined}
      onGo={(e) => set(`${block.id}.${e.id}`, 'replace')} onClose={shut} />
  );
}

export function FilterChip({ on, tint, onClick, children }: { on: boolean; tint: Tint; onClick: () => void; children: React.ReactNode }) {
  const t = TINT[tint];
  return (
    <button onClick={onClick} aria-pressed={on}
      className={'tap shrink-0 rounded-full px-2.5 py-1 text-sm font-bold ring-1 ' + (on ? `${t.solid} ${t.ring} text-white` : 'bg-card ring-line hover:ring-ink')}>
      {children}
    </button>
  );
}

