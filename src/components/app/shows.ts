'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { asVisitorNow, useAsVisitor } from '@/components/useVillager';

// "Show in my app" (Build 15, docs/blocks/ghosts.md): waiting updates a player keeps in their own view of the app until
// they go live or are turned down. Signed in, a row each in draft_shows (20261220200000_own_drafts.sql), only ever the
// player's own. Signed out, a list on this device under its own key (not with unsent work, which expires and is
// capped). Signing in moves the device's list onto the account.
//
// Each time a game's page shows, the list is read again: an update that went live leaves quietly; one turned down,
// removed or withdrawn leaves with one note ("An update you were showing for Anna was turned down"), said once.
//
// In Visitor view none of it is a visitor's: no update is laid in and no note is said. The list isn't even read, since reading
// it clears the decided ones: their notes wait until they're back as themselves. A tick made there lasts until the page is
// loaded again and never reaches the account.

type Row = Record<string, unknown>;
const NO_NOTES: string[] = [];
const WAITING = new Set(['checking', 'open']);
const deviceKey = (gameId: string) => `village:shows:${gameId}`;

function readDevice(gameId: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(deviceKey(gameId)) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; }
  catch { return []; }
}
function writeDevice(gameId: string, ids: string[]) {
  try { if (ids.length) localStorage.setItem(deviceKey(gameId), JSON.stringify(ids)); else localStorage.removeItem(deviceKey(gameId)); }
  catch { /* storage blocked: the tick lasts for this visit only */ }
}

interface Store { ids: Set<string>; /** Ticked in Visitor view. */ visitor: Set<string>; notes: string[]; me: string | null | undefined; loaded: boolean; version: number; listeners: Set<() => void> }
const stores = new Map<string, Store>();
function storeOf(gameId: string): Store {
  let s = stores.get(gameId);
  if (!s) { s = { ids: new Set(), visitor: new Set(), notes: [], me: undefined, loaded: false, version: 0, listeners: new Set() }; stores.set(gameId, s); }
  return s;
}
const changed = (s: Store) => { s.version++; s.listeners.forEach((l) => l()); };

/** What a decided update says when it leaves your view. Null: it went live, nothing to say. */
function leaving(status: string, title: string): string | null {
  if (status === 'stable' || status === 'preview') return null;
  const what = `An update you were showing for ${title}`;
  return status === 'withdrawn' ? `${what} was taken back by the player who sent it.` : `${what} was turned down.`;
}

/** Reads the game's list again: the account's rows, or this device's. */
async function load(gameId: string) {
  const s = storeOf(gameId);
  const db = browserClient();
  if (!db) return;
  const me = (await db.auth.getSession()).data.session?.user.id ?? null;
  s.me = me;
  let rows: { id: string; status: string; title: string }[] = [];
  if (me) {
    // Ticks made while signed out move onto the account (only those still waiting are allowed in).
    const device = readDevice(gameId);
    if (device.length) {
      const { error } = await db.from('draft_shows').upsert(device.map((id) => ({ draft_id: id, player_id: me })), { onConflict: 'draft_id,player_id', ignoreDuplicates: true });
      if (error) console.warn('Device ticks not moved to the account:', error.message);
      writeDevice(gameId, []);
    }
    const { data, error } = await db.from('draft_shows').select('draft_id, draft:drafts!inner(status, title, game_id)').eq('player_id', me).eq('draft.game_id', gameId);
    if (error) { console.warn('Shown updates not loaded:', error.message); return; }
    rows = ((data ?? []) as Row[]).map((r) => { const d = (Array.isArray(r.draft) ? r.draft[0] : r.draft) as Row; return { id: r.draft_id as string, status: d.status as string, title: d.title as string }; });
  } else {
    const ids = readDevice(gameId);
    if (ids.length) {
      const { data } = await db.from('drafts').select('id, status, title').in('id', ids);
      const found = new Map(((data ?? []) as Row[]).map((r) => [r.id as string, r]));
      // One the database no longer shows (removed by a moderator) is turned down too.
      rows = ids.map((id) => ({ id, status: (found.get(id)?.status as string) ?? 'removed', title: (found.get(id)?.title as string) ?? 'an entry' }));
    }
  }
  const keep = rows.filter((r) => WAITING.has(r.status));
  const gone = rows.filter((r) => !WAITING.has(r.status));
  for (const r of gone) { const n = leaving(r.status, r.title); if (n) s.notes.push(n); }
  if (gone.length) {
    if (me) {
      const { error } = await db.from('draft_shows').delete().eq('player_id', me).in('draft_id', gone.map((r) => r.id));
      if (error) console.warn('Decided updates not cleared from your view:', error.message);
    } else writeDevice(gameId, keep.map((r) => r.id));
  }
  s.ids = new Set(keep.map((r) => r.id));
  s.loaded = true;
  changed(s);
}

/** Before the first answer, and while the browser takes over what the server drew, even if the answer is here already (waiting.ts). */
const NONE = new Set<string>();
const inflight = new Map<string, Promise<void>>();
/** Loads once for everyone asking at the same moment; again when `fresh`, or when who's signed in changed. */
function ensure(gameId: string, meId: string | null | undefined, fresh: boolean) {
  const s = storeOf(gameId);
  if (!fresh && s.loaded && (meId === undefined || s.me === meId)) return;
  if (inflight.has(gameId)) return;
  const p = load(gameId).catch((err) => console.warn('Shown updates not loaded:', err)).finally(() => inflight.delete(gameId));
  inflight.set(gameId, p);
}

/** The updates you keep in your view of this game's app. `meId`: who's signed in (undefined while unknown). */
export function useShows(gameId: string, meId?: string | null) {
  const s = storeOf(gameId), visiting = useAsVisitor();
  const version = useSyncExternalStore((l) => { s.listeners.add(l); return () => { s.listeners.delete(l); }; }, () => s.version, () => 0);
  useEffect(() => { if (!asVisitorNow()) ensure(gameId, meId, false); }, [gameId, meId, visiting]);
  return !version ? NONE : visiting ? s.visitor : s.ids;
}

/** Read again each time a game's page shows (PageView), so decided updates leave. */
export function useShowsPage(gameId: string) {
  const visiting = useAsVisitor();
  useEffect(() => { if (!asVisitorNow()) ensure(gameId, undefined, true); }, [gameId, visiting]);
}

/** Ticks or unticks "Show in my app". Returns an error in plain words, or null. `visiting`: in Visitor view. */
export async function setShown(gameId: string, draftId: string, on: boolean, visiting = false): Promise<string | null> {
  const s = storeOf(gameId);
  if (visiting) {
    s.visitor = new Set(s.visitor);
    if (on) s.visitor.add(draftId); else s.visitor.delete(draftId);
    changed(s);
    return null;
  }
  const db = browserClient();
  const was = s.ids.has(draftId);
  if (was === on) return null;
  const next = new Set(s.ids);
  if (on) next.add(draftId); else next.delete(draftId);
  s.ids = next;
  changed(s);
  const me = db ? (await db.auth.getSession()).data.session?.user.id ?? null : null;
  if (!db || !me) { writeDevice(gameId, [...next]); return null; }
  const { error } = on
    ? await db.from('draft_shows').upsert({ draft_id: draftId, player_id: me }, { onConflict: 'draft_id,player_id', ignoreDuplicates: true })
    : await db.from('draft_shows').delete().eq('player_id', me).eq('draft_id', draftId);
  if (!error) return null;
  // Put the tick back as it was.
  const back = new Set(s.ids);
  if (was) back.add(draftId); else back.delete(draftId);
  s.ids = back;
  changed(s);
  return /slow down/i.test(error.message) ? error.message : "Couldn't save that. Try again.";
}

function clearNotes(gameId: string) {
  const s = storeOf(gameId);
  s.notes = [];
  changed(s);
}

/** Notes about updates that left your view, each said once (ShowNotes reads and clears them). */
export function useShowNotes(gameId: string): [string[], () => void] {
  const s = storeOf(gameId), visiting = useAsVisitor();
  const version = useSyncExternalStore((l) => { s.listeners.add(l); return () => { s.listeners.delete(l); }; }, () => s.version, () => 0);
  return [visiting || !version ? NO_NOTES : s.notes, () => clearNotes(gameId)];
}
