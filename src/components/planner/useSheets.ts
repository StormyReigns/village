'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { useVillager } from '@/components/useVillager';
import { MAX_ROWS, readSheet, sheetError, toSaved, type Sheet, type SheetSource } from '@/lib/player-sheets';

// A player's own sheets (docs/blocks/planner.md, "Sheets"): kept in their account (public.player_sheets, written only by save_sheet).
// A change shows at once and is saved a moment later; until the account has it, a copy is on this device, under this account and this
// sheet, so a lost connection or a closed tab loses nothing. Each save names the version it was made on, so two devices never write
// over each other without a word: the later one is told, and gets the newest.

export type SheetSave = 'saving' | 'saved' | 'error';
/** A sheet in the list. `waiting`: the account doesn't have it yet. */
export interface SheetHead { id: string; title: string; block: string; shared: boolean; updated: string; waiting?: boolean }
interface Held {
  game: string; who: string; block: string; sheet: Sheet;
  /** The account's version this came from; null while it's new. */
  version: number | null;
  shared: boolean; hidden: boolean; dirty: boolean; save: SheetSave; error: string | null; asked: number;
}
type State = Held | 'loading' | 'missing' | 'failed';

const here = new Map<string, State>();
const lists = new Map<string, { heads: SheetHead[]; asked: number } | 'failed'>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
/** The account is asked again after this long (another device may have changed it). */
const ASK_MS = 20_000;
/** Saved this long after the last change. */
const SAVE_MS = 900;

const slotOf = (who: string, id: string) => `${who}|${id}`;
const devicePrefix = (game: string, who: string) => `village:${game}:sheet:${who}:`;
interface Kept { block: string; version: number | null; title: string; sheet: unknown; at: number }
function readKept(game: string, who: string, id: string): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(devicePrefix(game, who) + id) ?? 'null') as Kept | null;
    return k && typeof k.block === 'string' ? k : null;
  } catch { return null; }
}
function writeKept(h: Held, id: string) {
  try {
    const key = devicePrefix(h.game, h.who) + id;
    if (h.dirty) localStorage.setItem(key, JSON.stringify({ block: h.block, version: h.version, title: h.sheet.title, sheet: toSaved(h.sheet), at: Date.now() } satisfies Kept));
    else localStorage.removeItem(key);
  } catch { /* storage unavailable: kept while the page is open */ }
}
/** The list has changed: it's read again the next time it shows, what's here staying until then. */
const stale = (game: string, who: string) => { const l = lists.get(`${game}|${who}`); if (l && l !== 'failed') lists.set(`${game}|${who}`, { ...l, asked: 0 }); };
/** Sheets with changes this device never got to the account. */
function waitingHere(game: string, who: string): (SheetHead & { version: number | null })[] {
  const out: (SheetHead & { version: number | null })[] = [], prefix = devicePrefix(game, who);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const id = key.slice(prefix.length), k = readKept(game, who, id);
      if (k) out.push({ id, title: k.title || 'My sheet', block: k.block, shared: false, updated: new Date(k.at || 0).toISOString(), waiting: true, version: k.version });
    }
  } catch { /* storage unavailable */ }
  return out;
}

const holds = (s: State | undefined): s is Held => typeof s === 'object';
function set(slot: string, id: string, more: Partial<Held>) {
  const h = here.get(slot);
  if (!holds(h)) return;
  const next = { ...h, ...more };
  here.set(slot, next);
  if ('sheet' in more || 'dirty' in more || 'version' in more) writeKept(next, id);
  tell();
}

const COLUMNS = 'id, block_key, title, sheet, version, shared, hidden_at';
async function read(game: string, who: string, id: string): Promise<State> {
  const { data, error } = await browserClient()!.from('player_sheets').select(COLUMNS).eq('id', id).eq('game_id', game).maybeSingle();
  if (error) throw new Error(error.message);
  const r = data as { block_key: string; title: string; sheet: unknown; version: number; shared: boolean; hidden_at: string | null } | null;
  return r ? { game, who, block: r.block_key, sheet: readSheet(r.title, r.sheet), version: r.version, shared: r.shared, hidden: Boolean(r.hidden_at), dirty: false, save: 'saved', error: null, asked: Date.now() } : 'missing';
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const sending = new Map<string, Promise<string | null>>();
/** Sends what's changed, one save at a time. Says what went wrong, or null. */
function push(slot: string, id: string): Promise<string | null> {
  const t = timers.get(slot);
  if (t) { clearTimeout(t); timers.delete(slot); }
  const before = sending.get(slot);
  if (before) return before.then((e) => e ?? push(slot, id));
  const h = here.get(slot), db = browserClient();
  if (!holds(h) || !h.dirty || !db) return Promise.resolve(null);
  const send = (async () => {
    set(slot, id, { save: 'saving', error: null });
    const { data, error } = await db.rpc('save_sheet', { p_id: id, g: h.game, b: h.block, p: toSaved(h.sheet), p_version: h.version }).then((r) => r, (e: Error) => ({ data: null, error: e }));
    if (error && /another device|isn't there any more/.test(error.message)) {
      const now = await read(h.game, h.who, id).catch(() => null);
      if (now === 'missing') { here.set(slot, now); writeKept({ ...h, dirty: false }, id); tell(); return 'You deleted this sheet on another device.'; }
      // A save that got there though its answer didn't: the account already has exactly this.
      if (holds(now!) && JSON.stringify(toSaved(now.sheet)) === JSON.stringify(toSaved(h.sheet))) { set(slot, id, { version: now.version, save: 'saved', dirty: here.get(slot) !== h && (here.get(slot) as Held).sheet !== h.sheet }); return null; }
      if (holds(now!)) { here.set(slot, { ...now, error: 'You changed this sheet on another device too, so here’s the newest. Your last change here wasn’t kept.' }); writeKept(now, id); tell(); }
      return error.message;
    }
    if (error) { const words = sheetError(error.message); set(slot, id, { save: 'error', error: words }); return words; }
    const same = (here.get(slot) as Held).sheet === h.sheet;
    set(slot, id, { version: data as number, dirty: !same, ...(same ? { save: 'saved' as const } : {}) });
    stale(h.game, h.who);
    return null;
  })().finally(() => sending.delete(slot));
  sending.set(slot, send);
  return send;
}
function later(slot: string, id: string) {
  const t = timers.get(slot);
  if (t) clearTimeout(t);
  timers.set(slot, setTimeout(() => { void push(slot, id); }, SAVE_MS));
}

/** A new sheet of a Block, on this device only until something is picked for it. */
export function startSheet(game: string, who: string, block: string, title: string, from: string[] | Sheet = []): string {
  const whole = Array.isArray(from) ? null : from, cards = whole ? [] : (from as string[]);
  const id = crypto.randomUUID(), slot = slotOf(who, id), any = Boolean(whole) || cards.length > 0;
  // Started from rows already chosen (a party): it has something to keep, so it's saved like any change.
  here.set(slot, { game, who, block, sheet: whole ? { ...whole, title } : { title, rows: cards.slice(0, MAX_ROWS).map((card) => ({ card, set: {} })), own: [] }, version: null, shared: false, hidden: false, dirty: any, save: any ? 'saving' : 'saved', error: null, asked: Date.now() });
  tell();
  if (any) later(slot, id);
  return id;
}

/** Every sheet the player has in a game, the last changed first. `heads` is null until they're known. */
export function useSheetList(gameId: string, on: boolean) {
  const me = useVillager();
  const slot = me ? `${gameId}|${me.id}` : null;
  const list = useSyncExternalStore(subscribe, () => (slot ? lists.get(slot) : undefined), () => undefined);
  useEffect(() => {
    const db = browserClient();
    if (!db || !me || !slot || !on || lists.get(slot) === 'failed') return;
    const had = lists.get(slot);
    if (had && had !== 'failed' && Date.now() - had.asked < ASK_MS) return;
    db.from('player_sheets').select('id, block_key, title, shared, updated_at').eq('game_id', gameId).order('updated_at', { ascending: false }).then(({ data, error }) => {
      if (error) { console.warn('Your sheets:', error.message); if (!had) { lists.set(slot, 'failed'); tell(); } return; }
      const heads = (data as { id: string; block_key: string; title: string; shared: boolean; updated_at: string }[]).map((r): SheetHead => ({ id: r.id, title: r.title, block: r.block_key, shared: r.shared, updated: r.updated_at }));
      const waiting = waitingHere(gameId, me.id);
      for (const w of waiting) { const h = heads.find((x) => x.id === w.id); if (h) h.waiting = true; else if (w.version === null) heads.unshift(w); }
      lists.set(slot, { heads, asked: Date.now() });
      tell();
    });
  }, [gameId, me, slot, on, list]);

  const remove = useCallback(async (id: string): Promise<string | null> => {
    const db = browserClient();
    if (!db || !me) return 'Sign in first.';
    const at = slotOf(me.id, id), t = timers.get(at);
    if (t) { clearTimeout(t); timers.delete(at); }
    await sending.get(at);
    const { error } = await db.from('player_sheets').delete().eq('id', id);
    if (error) return 'Couldn’t delete it. Try again.';
    try { localStorage.removeItem(devicePrefix(gameId, me.id) + id); } catch { /* nothing kept */ }
    here.delete(at);
    const had = lists.get(`${gameId}|${me.id}`);
    if (had && had !== 'failed') lists.set(`${gameId}|${me.id}`, { ...had, heads: had.heads.filter((h) => h.id !== id) });
    tell();
    return null;
  }, [gameId, me]);
  const retry = useCallback(() => { if (slot) { lists.delete(slot); tell(); } }, [slot]);
  return { me, heads: list && list !== 'failed' ? list.heads : null, failed: list === 'failed', remove, retry };
}

/** One of the player's sheets, open. */
export function useSheet(gameId: string, id: string) {
  const me = useVillager(), who = me?.id;
  const slot = who ? slotOf(who, id) : null;
  const state = useSyncExternalStore(subscribe, () => (slot ? here.get(slot) : undefined), () => undefined);
  useEffect(() => {
    if (!slot || !who || !browserClient()) return;
    const had = here.get(slot);
    if (had === 'loading' || (holds(had) && (had.dirty || had.version === null || Date.now() - had.asked < ASK_MS))) return;
    if (!holds(had)) { here.set(slot, 'loading'); tell(); }
    read(gameId, who, id).then((now) => {
      const at = here.get(slot);
      if (holds(at) && at.dirty) return; // Changed while it was being read: the save sorts it out.
      const kept = readKept(gameId, who, id);
      if (kept && (now === 'missing' ? kept.version === null : holds(now) && kept.version === now.version)) {
        here.set(slot, { ...(holds(now) ? now : { game: gameId, who, version: null, shared: false, hidden: false, asked: Date.now() }), block: kept.block, sheet: readSheet(kept.title, kept.sheet), dirty: true, save: 'saving', error: null });
        tell();
        void push(slot, id);
        return;
      }
      if (kept && holds(now)) { writeKept(now, id); now.error = 'You changed this sheet on another device since, so here’s the newest.'; }
      here.set(slot, now);
      tell();
    }).catch((e: Error) => {
      console.warn('Your sheet:', e.message);
      if (!holds(here.get(slot))) { here.set(slot, 'failed'); tell(); }
    });
  }, [gameId, id, slot, who]);

  // Leaving the sheet (or the page): what's waiting goes now. If it can't, it's on the device and goes next time.
  useEffect(() => {
    if (!slot) return;
    const away = () => { if (timers.has(slot)) void push(slot, id); };
    const back = () => { const h = here.get(slot); if (holds(h) && h.dirty) void push(slot, id); };
    window.addEventListener('pagehide', away);
    window.addEventListener('online', back);
    return () => { window.removeEventListener('pagehide', away); window.removeEventListener('online', back); away(); };
  }, [slot, id]);

  const change = useCallback((next: (s: Sheet) => Sheet) => {
    const h = slot ? here.get(slot) : undefined;
    if (!slot || !holds(h)) return;
    const sheet = next(h.sheet);
    if (sheet === h.sheet) return;
    set(slot, id, { sheet, dirty: true, save: 'saving', error: null });
    later(slot, id);
  }, [slot, id]);
  const share = useCallback(async (on: boolean): Promise<string | null> => {
    const db = browserClient();
    if (!db || !slot) return 'Sign in to share your sheet.';
    // Making it private never waits on a save that may fail.
    const failed = await push(slot, id);
    if (failed && on) return failed;
    const { error } = await db.rpc('share_sheet', { p_id: id, on_off: on });
    if (error) return sheetError(error.message);
    set(slot, id, { shared: on });
    if (who) stale(gameId, who);
    return null;
  }, [slot, id, gameId, who]);
  return { me, held: holds(state) ? state : null, missing: state === 'missing', failed: state === 'failed', change, share };
}

// ---------------------------------------------------------------- What the Block holds now

const sources = new Map<string, { src: SheetSource | 'failed'; at: number }>(), asking = new Set<string>();
/** Asked for as soon as it's likely to be needed (a sheet's row is pressed). What's here shows until the newer one comes. */
export function loadSource(gameId: string, block: string) {
  const key = `${gameId}/${block}`, had = sources.get(key);
  if (asking.has(key) || (had && had.src !== 'failed' && Date.now() - had.at < 15_000)) return;
  asking.add(key);
  fetch(`/api/sheet-source/${encodeURIComponent(gameId)}/${encodeURIComponent(block)}`)
    .then((r) => { if (!r.ok) throw new Error(`answered ${r.status}`); return r.json() as Promise<SheetSource>; })
    .then((src) => { sources.set(key, { src, at: Date.now() }); })
    .catch((e) => { console.warn('A sheet’s entries:', e); if (!had || had.src === 'failed') sources.set(key, { src: 'failed', at: Date.now() }); })
    .finally(() => { asking.delete(key); tell(); });
}
export function useSource(gameId: string, block: string | undefined): SheetSource | 'loading' | 'failed' {
  const key = `${gameId}/${block}`, asked = useRef('');
  useEffect(() => {
    if (!block) return;
    if (asked.current !== key) { asked.current = key; loadSource(gameId, block); }
    // Back from fixing an entry, or from another tab: the sheet shows the entry as it is now.
    const seen = () => { if (document.visibilityState === 'visible') loadSource(gameId, block); };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [gameId, block, key]);
  return useSyncExternalStore(subscribe, () => (block ? sources.get(key)?.src : undefined) ?? 'loading', () => 'loading');
}
