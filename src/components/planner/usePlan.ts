'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Entry, Route } from '@/data/pages';
import { browserClient } from '@/lib/supabase/browser';
import { matchParties, type KeptParty } from '@/lib/shelf';
import { onWhose, whose } from '@/lib/whose';
import { PLAN_EVENT, planStore } from '@/components/app/party-store';
import { useVillager } from '@/components/useVillager';
import { EMPTY_PLAN, fromSaved, keepSpare, planKey, samePlan, tidyPlan, toSaved, withSpare, type BackRefs, type Known, type Plan, type Refs } from '@/lib/planner';

// One Planner Block's plans (docs/blocks/planner.md): your party for each route, kept on this device
// for everyone and in your account when signed in (public.party_plans, written only by
// save_party_plan in 20261115000000_planner.sql). The newer copy wins when the two differ. The device keeps
// each account's apart, and the ones made signed out (src/lib/shelf.ts).

export type PlanSave = 'device' | 'saving' | 'saved' | 'error';

type Kept = Plan & KeptParty;
type Store = Record<string, Kept>;
const NONE: Store = {};

function readDevice(gameId: string, block: string, of: string | null): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(planStore(gameId, block, of)) ?? '{}');
    return raw && typeof raw === 'object' ? raw as Store : {};
  } catch { return {}; }
}
function writeDevice(gameId: string, block: string, of: string | null, store: Store) {
  try { localStorage.setItem(planStore(gameId, block, of), JSON.stringify(store)); } catch { /* storage unavailable */ }
}

/** Database errors in words a player can act on. */
export function planError(message: string): string {
  if (/save your party first|sign in to share/i.test(message)) return message.replace(/^.*?(Save your party first|Sign in to share)/i, '$1');
  if (/slow down|party is full|twice|isn.t in this game/i.test(message)) return message.replace(/^.*?(Slow down|Your party is full|Someone)/i, '$1');
  if (/row-level security|permission/i.test(message)) return "That wasn't allowed. Try signing in again.";
  if (/fetch|network/i.test(message)) return "Couldn't reach the village. Your party is kept on this device.";
  if (/save_party_plan|schema cache|does not exist|PGRST/i.test(message)) return 'Saving to your account isn’t switched on yet. Your party is kept on this device.';
  return message;
}

/** What a plan can pick from: the roster, the classes (with each one's tier) and each gear slot's items. */
export interface PlanSources {
  roster: Entry[];
  /** The whole roster, for reading and sending the account's plans for other routes too. Without it, `roster` is all there is. */
  everyone?: Entry[];
  classes?: { entries: Entry[]; band: (e: Entry) => string };
  /** `fits`: whether its tag limit takes an item. */
  slots?: { key: string; entries: Entry[]; count: number; fits?: (e: Entry) => boolean }[];
}

export function usePlan(gameId: string, blockKey: string, sources: PlanSources, route: Route | 'all', size: number) {
  const roster = sources.roster;
  const me = useVillager();
  // Whose parties are on screen: the account's, or the ones made signed out.
  const of = useSyncExternalStore(onWhose, whose, () => null);
  const key = planKey(route);
  // Entry ids and cards both ways, per Block, and what a stored plan may hold.
  const { known, whole, refs, back, held } = useMemo(() => {
    const there = (es: Entry[]) => new Map(es.map((e) => [e.id, e.ref?.card]));
    const backOf = (es: Entry[]) => new Map(es.flatMap((e) => (e.ref ? [[e.ref.card, e.id] as const] : [])));
    const cls = sources.classes?.entries ?? [];
    const slots = sources.slots ?? [];
    const known: Known = {
      ids: new Set(roster.map((e) => e.id)), size,
      classBand: new Map(cls.map((e) => [e.id, sources.classes!.band(e)])),
      slots: Object.fromEntries(slots.map((s) => [s.key, { ids: new Set(s.entries.map((e) => e.id)), count: s.count, fits: s.fits && new Set(s.entries.filter(s.fits).map((e) => e.id)) }])),
    };
    // A plan for another route holds people who aren't on this one: they're known when it's read or sent, and only here left out.
    const everyone = sources.everyone ?? roster, whole: Known = { ...known, ids: new Set(everyone.map((e) => e.id)) };
    const r = there(everyone), rb = backOf(everyone), c = there(cls), cb = backOf(cls);
    const items = Object.fromEntries(slots.map((s) => [s.key, { to: there(s.entries), from: backOf(s.entries) }]));
    const refs: Refs = { roster: (id) => r.get(id), classes: (id) => c.get(id), item: (slot, id) => items[slot]?.to.get(id) };
    const back: BackRefs = { roster: (card) => rb.get(card), classes: (card) => cb.get(card),
      // From a slot that's gone: whichever Block has it, so tidyPlan can find it a place.
      item: (slot, card) => (items[slot] ? [items[slot]] : Object.values(items)).map((i) => i.from.get(card)).find(Boolean) };
    return { known, whole, refs, back, held: (card: string) => Object.values(items).some((i) => i.from.has(card)) };
  }, [roster, sources.everyone, sources.classes, sources.slots, size]);
  const [store, setStore] = useState<Store>({});
  // Whose plans have been read from this device (none can be before the page is up). Someone else's are never shown, not even for a moment.
  const [readOf, setReadOf] = useState<string | null | undefined>(undefined), ready = readOf === of;
  const [save, setSave] = useState<PlanSave>('device');
  const [error, setError] = useState<string | null>(null);
  // Each route's saved row in the account: its id (for a shared link) and whether it's shared.
  const [rows, setRows] = useState<Record<string, { id: string; shared: boolean }>>({});
  const latest = useRef<Store>({});
  useEffect(() => { latest.current = store; });

  const linked = useRef<string | null>(null);
  // This device's plans, read once the page is up, and again when someone signs in or out.
  useEffect(() => {
    linked.current = null;
    setStore(latest.current = readDevice(gameId, blockKey, of));
    setReadOf(of);
    setRows({});
  }, [gameId, blockKey, of]);

  /** The account's own copy of each route's party, as last read or sent, for what this Planner can't show of it (withSpare). */
  const theirs = useRef<Map<string, unknown> | null>(null);
  useEffect(() => { theirs.current = null; }, [gameId, blockKey, of]);

  /** Sends one route's plan to your account. */
  const push = useCallback(async (k: string, plan: Plan & Partial<KeptParty>) => {
    const db = browserClient();
    // Someone else is signed in by now: it waits on its own shelf.
    if (!db || !me || whose() !== me.id) return;
    // Made signed out: what the account has is asked first, below.
    if (plan.out) { setSave('device'); return; }
    setSave('saving');
    if (!theirs.current) {
      const { data, error: err } = await db.from('party_plans').select('route, plan').eq('game_id', gameId).eq('block_key', blockKey);
      if (whose() !== me.id) return;
      if (err) { setSave('error'); setError(planError(err.message)); return; }
      theirs.current = new Map((data ?? []).map((r) => [r.route as string, (r.plan as { party?: unknown } | null)?.party]));
    }
    const mine = toSaved(tidyPlan(plan, whole), refs).party;
    let sent = withSpare(mine, theirs.current.get(k), whole, held);
    const go = () => db.rpc('save_party_plan', { g: gameId, b: blockKey, r: k, p: { party: sent.party } });
    let { error: err } = await go();
    // What's kept unseen never stops a party from saving: an entry since taken out of the game, say.
    if (err && sent.more && /doesn.t fit/i.test(err.message)) { sent = { party: mine, more: false }; ({ error: err } = await go()); }
    if (err) { setSave('error'); setError(planError(err.message)); return; }
    theirs.current?.set(k, sent.party);
    setSave('saved');
    setError(null);
  }, [me, gameId, blockKey, refs, whole, held]);

  const pending = useRef<{ k: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const flush = useCallback(async () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    const kept = latest.current[p.k];
    if (kept) await push(p.k, kept);
  }, [push]);
  useEffect(() => () => { flush(); }, [flush]);
  /** Sends a route's plan a moment after its last change. */
  const later = useCallback((k: string) => {
    if (!me) return;
    setSave('saving');
    if (pending.current && pending.current.k !== k) flush();
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { k, timer: setTimeout(() => { flush(); }, 1000) };
  }, [me, flush]);
  // Changed by a hold, here or on another Page (app/party-store.ts). What it couldn't send itself is newer than what was here: it goes now.
  useEffect(() => {
    const again = () => {
      const was = latest.current, now = readDevice(gameId, blockKey, of);
      // It may have changed the account's copy too.
      theirs.current = null;
      latest.current = now;
      setStore(now);
      const k = Object.keys(now).find((x) => now[x].at > (was[x]?.at ?? 0));
      if (k !== undefined) later(k);
    };
    window.addEventListener(PLAN_EVENT, again);
    return () => window.removeEventListener(PLAN_EVENT, again);
  }, [gameId, blockKey, of, later]);

  // Signed in: read your account's plans once. For each route the newer copy wins; one that's newer
  // on this device (or only here) is sent up.
  useEffect(() => {
    if (!me?.id || of !== me.id || linked.current === me.id || !roster.length) return;
    const db = browserClient();
    if (!db) return;
    linked.current = me.id;
    (async () => {
      const ask = (cols: string) => db.from('party_plans').select(cols).eq('game_id', gameId).eq('block_key', blockKey);
      let res = await ask('id, route, plan, updated_at, shared');
      // Before the sharing SQL (20261118000000_planner_share.sql) there's no shared column: read without it.
      if (res.error && /shared/i.test(res.error.message)) res = await ask('id, route, plan, updated_at');
      const { data: raw, error: err } = res;
      const data = raw as unknown as { id: string; route: string; plan: unknown; updated_at: string; shared?: boolean }[] | null;
      if (whose() !== me.id) return;
      if (err) { setError(planError(err.message)); setSave('error'); return; }
      setRows(Object.fromEntries(((data ?? []) as { id: string; route: string; shared?: boolean }[]).map((r) => [r.route, { id: r.id, shared: Boolean(r.shared) }])));
      const party = (p: unknown) => (p as { party?: unknown[] } | null)?.party;
      theirs.current = new Map((data ?? []).map((r) => [r.route, party(r.plan)]));
      const device = readDevice(gameId, blockKey, me.id);
      // Gear with no slot today comes along from this device's copy, unless that one was made signed out: it isn't the same party.
      const same = (k: string) => (device[k]?.out ? undefined : device[k]);
      const { now: merged, send: toSend, back: spare } = matchParties<Kept>(device, Object.fromEntries((data ?? []).map((r) =>
        [r.route, { plan: { ...keepSpare(fromSaved(r.plan, back), same(r.route), whole), at: Date.parse(r.updated_at) || 0 }, some: Boolean(party(r.plan)?.length) }])));
      setStore(latest.current = merged);
      writeDevice(gameId, blockKey, me.id, merged);
      // Made signed out where the account has one already: kept for when nobody's signed in.
      if (Object.keys(spare).length) writeDevice(gameId, blockKey, null, { ...spare, ...readDevice(gameId, blockKey, null) });
      for (const k of toSend) await push(k, merged[k]);
      if (!toSend.length) setSave('saved');
    })().catch(() => { linked.current = null; });
  }, [me?.id, of, gameId, blockKey, back, whole, roster.length, push]);

  const shown = ready ? store : NONE;
  const plan = useMemo(() => tidyPlan(shown[key] ?? EMPTY_PLAN, known), [shown, key, known]);

  /** Changes this route's plan: kept at once, sent to your account a moment after the last change. */
  const setPlan = useCallback((next: Plan) => {
    if (!ready || samePlan(next, plan)) return;
    const had = latest.current[key];
    const updated: Store = { ...latest.current, [key]: { ...keepSpare(next, had, known), at: Date.now(), ...(had?.out || (!of && !had) ? { out: true as const } : {}) } };
    latest.current = updated;
    setStore(updated);
    writeDevice(gameId, blockKey, of, updated);
    later(key);
  }, [ready, of, plan, key, gameId, blockKey, known, later]);

  /** Shares this route's party by its link, or makes it private again (saving it first). The link's
   *  plan id, or an error in words. */
  const share = useCallback(async (on: boolean): Promise<{ id?: string; error?: string }> => {
    const db = browserClient();
    if (!db || !me) return { error: 'Sign in to share your party.' };
    if (pending.current) await flush();
    else await push(key, latest.current[key] ?? EMPTY_PLAN);
    const { data, error: err } = await db.rpc('share_party_plan', { g: gameId, b: blockKey, r: key, on_off: on });
    if (err) return { error: planError(err.message) };
    const id = data as string;
    setRows((r) => ({ ...r, [key]: { id, shared: on } }));
    return { id };
  }, [me, flush, push, key, gameId, blockKey]);

  return { plan, setPlan, ready, of, save: me ? save : 'device' as PlanSave, error, signedIn: Boolean(me), shared: rows[key]?.shared ? rows[key].id : null, share,
    /** Every route's plan as kept (the All view's runs). */
    all: shown as Record<string, Plan> };
}
