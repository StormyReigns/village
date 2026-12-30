'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { useVillager } from '@/components/useVillager';
import { EMPTY_MAP, mapError, readMap, toSaved, type MyMap } from '@/lib/my-map';

// Your own map of one game (docs/blocks/world.md, "My map"): kept on this device for everyone, and in your account when signed in
// (public.player_maps, written only by save_my_map). Copied from a party's plan (planner/usePlan.ts), with two differences. Each
// account has its own copy on the device, so someone else signing in here never sees yours, or saves it as theirs. And a copy
// knows whether it has changes the account hasn't, so clocks only matter when both have changed. The same map holds a player's pins
// over the community's maps (useOwnPins), each saying which it's over.

export type MapSave = 'device' | 'loading' | 'saving' | 'saved' | 'error';

/** `synced`: the account's own time for the copy this one came from. `dirty`: changed here since. */
interface Kept { map: MyMap; at: number; synced?: string; dirty?: boolean }
interface Row { id: string; shared: boolean }

const GUEST = 'guest';
const deviceKey = (gameId: string, who: string) => `village:${gameId}:my-map:${who}`;
function readDevice(gameId: string, who: string): Kept | null {
  try {
    const raw = JSON.parse(localStorage.getItem(deviceKey(gameId, who)) ?? 'null') as (Omit<Kept, 'map'> & { map: unknown }) | null;
    return raw && typeof raw === 'object' ? { map: readMap(raw.map), at: Number(raw.at) || 0, ...(typeof raw.synced === 'string' ? { synced: raw.synced } : {}), ...(raw.dirty ? { dirty: true } : {}) } : null;
  } catch { return null; }
}
function writeDevice(gameId: string, who: string, kept: Kept | null) {
  try {
    if (kept) localStorage.setItem(deviceKey(gameId, who), JSON.stringify({ ...kept, map: toSaved(kept.map) }));
    else localStorage.removeItem(deviceKey(gameId, who));
  } catch { /* storage unavailable: kept while the page is open */ }
}

/** What this page already has, by game and person, so going back and forth between the two maps reads nothing again. */
const here = new Map<string, { kept: Kept; row: Row | null; asked: number }>();
/** The account is asked again after this long (another device may have changed it). */
const ASK_MS = 60_000;
/** Saved this long after the last change. */
const SAVE_MS = 1000;

/** The device is read as soon as it's known who's here, which the server and the first drawing never do. `on`: false keeps nothing. */
export function useMyMap(gameId: string, on = true) {
  const me = useVillager();
  const who = !on || me === undefined ? null : me?.id ?? GUEST;
  const slot = who && `${gameId}|${who}`;
  const [, redraw] = useState(0);
  const [status, setStatus] = useState<{ slot: string; save: MapSave; error: string | null } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  if (slot && who && !here.has(slot)) here.set(slot, { kept: readDevice(gameId, who) ?? { map: EMPTY_MAP, at: 0 }, row: null, asked: 0 });
  const now = slot ? here.get(slot)! : null;

  const say = useCallback((save: MapSave, error: string | null = null) => { if (alive.current && slot) setStatus({ slot, save, error }); }, [slot]);
  const keep = useCallback((kept: Kept) => {
    if (!slot || !who) return;
    here.set(slot, { ...here.get(slot)!, kept });
    writeDevice(gameId, who, kept);
    if (alive.current) redraw((n) => n + 1);
  }, [slot, who, gameId]);

  /** Sends the map to the account. A change made while it's on its way stays unsent, and goes next. */
  const push = useCallback(async (): Promise<string | null> => {
    const db = browserClient();
    if (!db || !slot || who === GUEST) return null;
    const sent = here.get(slot)!.kept;
    say('saving');
    let { data, error } = await db.rpc('save_my_map', { g: gameId, p: toSaved(sent.map) });
    if (error && /on a map of this game/.test(error.message)) {
      // Builders turned one of the maps into something else. Its pins stay on this device, and never stop the rest from saving.
      const { data: maps } = await db.from('game_blocks').select('block_key').eq('game_id', gameId).eq('look', 'map').not('page_key', 'is', null);
      const there = new Set((maps ?? []).map((b) => b.block_key as string));
      if (maps) ({ data, error } = await db.rpc('save_my_map', { g: gameId, p: toSaved({ ...sent.map, pins: sent.map.pins.filter((p) => !p.on || there.has(p.on)) }) }));
    }
    if (error) { const words = mapError(error.message); say('error', words); return words; }
    const latest = here.get(slot)!.kept;
    if (latest.map === sent.map) { keep({ map: sent.map, at: sent.at, synced: data as string }); say('saved'); }
    else keep({ ...latest, synced: data as string });
    return null;
  }, [slot, who, gameId, keep, say]);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    return slot && here.get(slot)!.kept.dirty ? push() : null;
  }, [slot, push]);
  // Leaving the map (or the page): what's waiting goes now. If it can't, it's on the device and goes next time.
  useEffect(() => {
    const away = () => { if (timer.current) void flush(); };
    window.addEventListener('pagehide', away);
    return () => { window.removeEventListener('pagehide', away); away(); };
  }, [flush]);

  // Signed in: the account's copy, read as the map is first opened.
  useEffect(() => {
    const db = browserClient();
    if (!db || !slot || !who || who === GUEST) return;
    const had = here.get(slot)!;
    if (Date.now() - had.asked < ASK_MS) return;
    here.set(slot, { ...had, asked: Date.now() });
    (async () => {
      const { data, error } = await db.from('player_maps').select('id, layout, shared, updated_at').eq('game_id', gameId).maybeSingle();
      if (error) throw new Error(error.message);
      const row = data as { id: string; layout: unknown; shared: boolean; updated_at: string } | null;
      const { kept } = here.get(slot)!;
      here.set(slot, { ...here.get(slot)!, row: row && { id: row.id, shared: row.shared } });
      if (!row) {
        // Laid out before signing in: it becomes theirs, once.
        const guest = kept.map.pins.length ? null : readDevice(gameId, GUEST);
        if (guest?.map.pins.length) { keep({ map: guest.map, at: guest.at, dirty: true }); writeDevice(gameId, GUEST, null); here.delete(`${gameId}|${GUEST}`); }
        if (here.get(slot)!.kept.map.pins.length) await push(); else { redraw((n) => n + 1); say('saved'); }
        return;
      }
      // Changes made here win over the copy they were made on; over a newer one, only when they're later.
      const mine = kept.dirty && (kept.synced === row.updated_at || kept.at > Date.parse(row.updated_at));
      if (mine) { await push(); redraw((n) => n + 1); return; }
      if (kept.synced !== row.updated_at || kept.dirty) keep({ map: readMap(row.layout), at: Date.parse(row.updated_at) || 0, synced: row.updated_at });
      else redraw((n) => n + 1);
      say('saved');
    })().catch((e: Error) => {
      const at = here.get(slot);
      if (at) here.set(slot, { ...at, asked: 0 });
      say('error', mapError(e.message));
    });
  }, [slot, who, gameId, keep, push, say]);

  /** Changes the map: kept at once, in the account a moment after the last change. */
  const change = useCallback((next: (m: MyMap) => MyMap) => {
    if (!slot) return;
    const was = here.get(slot)!.kept, map = next(was.map);
    if (map === was.map) return;
    keep({ ...was, map, at: Date.now(), dirty: true });
    if (who === GUEST) return;
    say('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, SAVE_MS);
  }, [slot, who, keep, say, flush]);

  /** Turns the link on or off, saving the map first. */
  const share = useCallback(async (on: boolean): Promise<{ id?: string; error?: string }> => {
    const db = browserClient();
    if (!db || !slot || who === GUEST) return { error: 'Sign in to share your map.' };
    // Making it private never waits on a save that may fail.
    const failed = await flush();
    if (failed && on) return { error: failed };
    const { data, error } = await db.rpc('share_my_map', { g: gameId, on_off: on });
    if (error) return { error: mapError(error.message) };
    here.set(slot, { ...here.get(slot)!, row: { id: data as string, shared: on } });
    redraw((n) => n + 1);
    return { id: data as string };
  }, [slot, who, gameId, flush]);

  const mine = status && status.slot === slot ? status : null;
  return {
    /** Null until it's known who's here. */
    map: now?.kept.map ?? null,
    change, share,
    signedIn: Boolean(me),
    save: (who === GUEST ? 'device' : mine?.save ?? (now?.row ? 'saved' : 'loading')) as MapSave,
    error: mine?.error ?? null,
    /** The link's id, while it's shared. */
    shared: now?.row?.shared ? now.row.id : null,
  };
}
