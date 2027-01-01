'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Block, Entry, EntryContent } from '@/data/pages';
import { browserClient } from '@/lib/supabase/browser';
import { ghostOf, needsBase, type Ghost, type WaitingDraft } from '@/lib/ghost';
import type { RouteName } from '@/lib/changes';
import { useGameSymbols } from '@/components/GameSymbol';
import { loadChecks, type Checks } from '@/lib/checks';

// Waiting updates for the game app's cards (Build 14, docs/blocks/ghosts.md). Loaded in the browser after the page
// shows, never in getApp, whose cache holds only what's live: one drafts query for the Page's Blocks (and, batched,
// for any other Block a peeked card belongs to), then the vote totals and your own votes for those Drafts, and the
// older versions fixes were written on, for the few that need merging. The index drafts_game_idx (game_id,
// block_key, status) serves it. Signed-out visitors read open Drafts too ("read drafts", init.sql).

type Row = Record<string, unknown>;
type Profile = { display_name?: string; username?: string } | null;
/** An entry's content with its lists there even when a Draft left them out. */
const filled = (c: unknown): EntryContent => { const x = (c ?? {}) as Partial<EntryContent>; return { ...x, name: x.name ?? '', categories: x.categories ?? {}, sections: x.sections ?? [] }; };
const authorOf = (p: unknown) => { const a = (Array.isArray(p) ? p[0] : p) as Profile; return a?.username || a?.display_name || 'a villager'; };

interface Store {
  /** Open Drafts on entries, by Block. A Block that's here was loaded, even with none. */
  drafts: Map<string, WaitingDraft[]>;
  /** The versions fixes were written on (null: couldn't be read). */
  bases: Map<number, EntryContent | null>;
  /** How many players saw each update, and whether you did (src/lib/checks.ts). */
  checks: Map<string, Checks>;
  wantBlocks: Set<string>;
  wantBases: Set<number>;
  timer: ReturnType<typeof setTimeout> | null;
  version: number;
  listeners: Set<() => void>;
}

const stores = new Map<string, Store>();
const empty = (): Store => ({ drafts: new Map(), bases: new Map(), checks: new Map(), wantBlocks: new Set(), wantBases: new Set(), timer: null, version: 0, listeners: new Set() });
function storeOf(gameId: string): Store {
  let s = stores.get(gameId);
  if (!s) stores.set(gameId, (s = empty()));
  return s;
}
/** What the server knew: nothing. Only read. */
const NOTHING = empty();
const changed = (s: Store) => { s.version++; s.listeners.forEach((l) => l()); };

/** Asks for Blocks (and older versions) to load; everything asked for in the same moment goes in one query each. */
function ask(gameId: string, blocks: string[], bases: number[] = [], fresh = false) {
  const s = storeOf(gameId);
  for (const b of blocks) if (fresh || !s.drafts.has(b)) s.wantBlocks.add(b);
  for (const id of bases) if (!s.bases.has(id)) s.wantBases.add(id);
  if (!s.wantBlocks.size && !s.wantBases.size) return;
  s.timer ??= setTimeout(() => { s.timer = null; load(gameId).catch((err) => console.warn('Waiting updates not loaded:', err)); }, 0);
}

async function load(gameId: string) {
  const s = storeOf(gameId);
  const db = browserClient();
  const blocks = [...s.wantBlocks], baseIds = [...s.wantBases];
  s.wantBlocks.clear();
  s.wantBases.clear();
  if (!db) return;
  if (blocks.length) {
    const { data, error } = await db.from('drafts')
      .select('id, card_id, block_key, base_revision_id, action, kind, theory, created_at, content, author_id, author:profiles!drafts_author_id_fkey(display_name, username)')
      .eq('game_id', gameId).in('block_key', blocks).in('status', ['open', 'checking']).in('action', ['edit', 'remove'])
      .not('card_id', 'is', null).order('created_at', { ascending: true }).limit(300);
    if (error) throw new Error(error.message);
    const found: WaitingDraft[] = ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string, cardId: r.card_id as string, blockKey: r.block_key as string,
      baseRevision: (r.base_revision_id as number | null) ?? null, action: r.action === 'remove' ? 'remove' : 'edit',
      kind: r.kind as string, theory: Boolean(r.theory), createdAt: r.created_at as string,
      content: filled(r.content), author: authorOf(r.author), authorId: r.author_id as string,
    }));
    for (const b of blocks) s.drafts.set(b, found.filter((d) => d.blockKey === b));
    const ids = found.map((d) => d.id);
    if (ids.length) {
      const me = (await db.auth.getSession()).data.session?.user.id;
      for (const [id, c] of await loadChecks(db, ids, me)) s.checks.set(id, c);
    }
    changed(s);
  }
  if (baseIds.length) {
    const { data } = await db.from('card_revisions').select('id, content').in('id', baseIds);
    for (const id of baseIds) s.bases.set(id, null);
    for (const r of (data ?? []) as Row[]) s.bases.set(r.id as number, filled(r.content));
    changed(s);
  }
}

/** The Home button asks for these too, and on a slow phone they can be here before the Page has taken over what the server drew. It has to
 *  start from what the server knew all the same, or the first draw differs and the browser throws the whole Page away and draws it
 *  again (React's error 418, 2026-12-31). So version 0 is the empty store, never the live one. */
function useStore(gameId: string) {
  const s = storeOf(gameId);
  const version = useSyncExternalStore(
    (l) => { s.listeners.add(l); return () => { s.listeners.delete(l); }; },
    () => s.version,
    () => 0,
  );
  return version ? s : NOTHING;
}

/** The Page's Blocks, loaded fresh in one query each time the Page shows (PageView). */
export function useWaitingPage(gameId: string, blockIds: string[]) {
  const key = blockIds.join('|');
  useEffect(() => { if (key) ask(gameId, key.split('|'), [], true); }, [gameId, key]);
}

/** After a fix is sent: every Block loaded so far, again. */
export function reloadWaiting(gameId: string) {
  const s = stores.get(gameId);
  if (s) ask(gameId, [...s.drafts.keys()], [], true);
}

/** How many updates wait on each entry of a Block, by entry id: for the small dot in a list. */
export function useWaitingCounts(gameId: string, block: Pick<Block, 'id' | 'entries'>): Map<string, number> {
  const s = useStore(gameId);
  useEffect(() => ask(gameId, [block.id]), [gameId, block.id]);
  const list = s.drafts.get(block.id);
  return useMemo(() => {
    const out = new Map<string, number>();
    if (!list?.length) return out;
    for (const e of block.entries) {
      const n = list.filter((d) => d.cardId === e.ref?.card).length;
      if (n) out.set(e.id, n);
    }
    return out;
  }, [list, block.entries]);
}

/** How many updates wait across these Blocks (a Page's), or null until they've loaded: for the Home button's builder
 *  tools (Build 22). */
export function useWaitingTotal(gameId: string, blockIds: string[]): number | null {
  const s = useStore(gameId);
  const key = blockIds.join('|');
  useEffect(() => { if (key) ask(gameId, key.split('|')); }, [gameId, key]);
  const ids = key ? key.split('|') : [];
  if (!ids.every((b) => s.drafts.has(b))) return null;
  return ids.reduce((n, b) => n + (s.drafts.get(b)?.length ?? 0), 0);
}

/** The waiting updates on one entry, oldest first, each ready to draw over the card. A fix written on an older
 *  version waits until that version has loaded, so it never shows newer edits as undone. */
export function useGhosts(gameId: string, block: Block | undefined, entry: Entry | undefined, routes: RouteName[]): Ghost[] {
  const s = useStore(gameId);
  const symbols = useGameSymbols(gameId);
  const card = entry?.ref?.card;
  const list = block ? s.drafts.get(block.id) : undefined;
  const mine = useMemo(() => (card ? (list ?? []).filter((d) => d.cardId === card) : []), [list, card]);
  const bases = mine.filter((d) => entry && needsBase(d, entry)).map((d) => d.baseRevision!);
  const baseKey = bases.join(',');
  useEffect(() => { if (block && card) ask(gameId, [block.id], baseKey ? baseKey.split(',').map(Number) : []); }, [gameId, block, card, baseKey]);
  const version = s.version;
  return useMemo(() => {
    if (!block || !entry) return [];
    void version;
    return mine.flatMap((d) => {
      const stale = needsBase(d, entry);
      const base = stale ? s.bases.get(d.baseRevision!) : undefined;
      // Still loading its older version, or that version couldn't be read: not shown rather than shown wrong.
      if (stale && !base) return [];
      const g = ghostOf(entry, d, base ?? undefined, block, routes, symbols);
      return g ? [g] : [];
    });
  }, [mine, entry, block, routes, symbols, s, version]);
}

/** How many players saw an update, and whether you did. */
export function useCheck(gameId: string, draftId: string | undefined): Checks {
  const s = useStore(gameId);
  return (draftId && s.checks.get(draftId)) || { seen: 0, mine: false };
}

/** After a check or taking it back: the new count at once, then the database's own. */
export async function recheck(gameId: string, draftId: string, mine: boolean) {
  const s = storeOf(gameId);
  const was = s.checks.get(draftId) ?? { seen: 0, mine: false };
  if (was.mine !== mine) { s.checks.set(draftId, { seen: Math.max(0, was.seen + (mine ? 1 : -1)), mine }); changed(s); }
  const db = browserClient();
  if (!db) return;
  const me = (await db.auth.getSession()).data.session?.user.id;
  for (const [id, c] of await loadChecks(db, [draftId], me)) s.checks.set(id, c);
  changed(s);
}
