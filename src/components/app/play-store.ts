import { useCallback, useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import { shelfKey } from '@/lib/shelf';
import { calls, note, readUnsent, sent, settle, type Unsent } from '@/lib/synced';
import { onWhose, whose } from '@/lib/whose';
import { linkFrom, linkId, LINKS_FULL, MOST_LINKS, readLinks, type Link } from '@/lib/together';

// What's yours in a game (docs/blocks/my-play.md): your marks (checklist ticks "block.entry", recruited units "recruited:block.entry",
// ...) and what you put together (src/lib/together.ts). One shared store per game, so every Block and panel agrees.
// Kept on this device; when you're signed in, also in your account (public.player_marks and player_links, read together by my_play), so
// they follow you to every device. What the account hasn't been told yet is kept too (src/lib/synced.ts), so what's taken away stays away.
// Each account has its own list here, and so has what's made signed out (src/lib/shelf.ts).

interface Store {
  ticks: Set<string>; links: Map<string, Link>;
  listeners: Set<() => void>; loaded: boolean;
  /** Whose list this is: the one it was read from, and the only one it's written to. */
  of: string | null;
  /** Whose account it's matched with, and whether it has answered: nothing is sent before. */
  me?: string; heard: boolean;
  /** Sends wait for each other. */
  work: Promise<unknown>;
}
/** Words for a refusal the player can do something about, for each kind on its own: a full list of marks says nothing about a link. */
interface Said { ticks: string | null; links: string | null }
const NOTHING_SAID: Said = { ticks: null, links: null };
const stores = new Map<string, Store>();
const NO_TICKS = new Set<string>(), NO_LINKS = new Map<string, Link>();
type Kind = 'ticks' | 'links';

function storeOf(gameId: string) {
  let s = stores.get(gameId);
  if (!s) { s = { ticks: NO_TICKS, links: NO_LINKS, listeners: new Set(), loaded: false, of: null, heard: false, work: Promise.resolve() }; stores.set(gameId, s); }
  return s;
}
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const marksIn = (v: unknown) => (Array.isArray(v) ? v.filter((m): m is string => typeof m === 'string') : []);
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
const listKey = (gameId: string, kind: Kind, who: string | null) => shelfKey(`village:${gameId}:${kind}`, who);
const unsentKey = (gameId: string, kind: Kind, who: string) => shelfKey(`village:${gameId}:${kind}-unsent`, who);
// Read from storage each time: another tab may have added to it.
const unsentOf = (gameId: string, kind: Kind, who: string) =>
  readUnsent(read(unsentKey(gameId, kind, who)), kind === 'ticks' ? marksIn(read(listKey(gameId, kind, who))) : readLinks(read(listKey(gameId, kind, who))).keys());
const setUnsent = (gameId: string, kind: Kind, who: string, u: Unsent) => write(unsentKey(gameId, kind, who), u);
/** Changed here: the account whose list it is hasn't heard. Signed out there's nobody to tell, and signing in sends all there is. */
const noteFor = (gameId: string, kind: Kind, id: string, on: boolean) => { const { of } = storeOf(gameId); if (of) setUnsent(gameId, kind, of, note(unsentOf(gameId, kind, of), id, on)); };

function setTicks(gameId: string, next: Set<string>) {
  const s = storeOf(gameId);
  s.ticks = next;
  write(listKey(gameId, 'ticks', s.of), [...next]);
  s.listeners.forEach((l) => l());
}
function setLinks(gameId: string, next: Map<string, Link>) {
  const s = storeOf(gameId);
  s.links = next;
  write(listKey(gameId, 'links', s.of), [...next.values()]);
  s.listeners.forEach((l) => l());
}

/** Reads what's on this device, once per game. */
function load(gameId: string) {
  const s = storeOf(gameId);
  if (s.loaded) return;
  s.loaded = true;
  s.of = whose();
  const had = s.ticks.size || s.links.size, ticks = marksIn(read(listKey(gameId, 'ticks', s.of))), links = readLinks(read(listKey(gameId, 'links', s.of)));
  s.ticks = ticks.length ? new Set(ticks) : NO_TICKS;
  s.links = links.size ? links : NO_LINKS;
  if (had || s.ticks.size || s.links.size) s.listeners.forEach((l) => l());
}
// Someone signed in or out: their own list, and nothing of the last one's.
onWhose(() => {
  for (const [gameId, s] of stores) if (s.loaded) { leave(gameId); s.loaded = false; load(gameId); }
});

// ------------------------------------------------------------------ The account

/** The account's answer, made true here: what's still to be sent stays on top of it. */
function takeTicks(gameId: string, me: string, account: string[]) {
  const s = storeOf(gameId);
  if (s.of !== me) return;
  const { now, unsent } = settle(unsentOf(gameId, 'ticks', me), account);
  setUnsent(gameId, 'ticks', me, unsent);
  if (now.size !== s.ticks.size || [...now].some((t) => !s.ticks.has(t))) setTicks(gameId, now);
}
function takeLinks(gameId: string, me: string, answer: unknown) {
  const s = storeOf(gameId);
  if (s.of !== me) return;
  const account = readLinks(answer), { now, unsent } = settle(unsentOf(gameId, 'links', me), account.keys());
  setUnsent(gameId, 'links', me, unsent);
  // The account's own copy where it has one: its names are today's.
  const next = new Map([...now].flatMap((id) => { const l = account.get(id) ?? s.links.get(id); return l ? [[id, l] as const] : []; }));
  if (JSON.stringify([...next.values()]) !== JSON.stringify([...s.links.values()])) setLinks(gameId, next);
}

/** Signed in: ask what the account has, once, and then send up what it hasn't. */
function join(gameId: string, me: string) {
  load(gameId);
  const s = storeOf(gameId), db = browserClient();
  if (!db || s.me === me || s.of !== me) return;
  s.me = me;
  s.heard = false;
  db.rpc('my_play', { g: gameId }).then(({ data, error }) => {
    if (s.me !== me) return;
    const all = data as { marks?: unknown; links?: unknown } | null;
    if (error || !Array.isArray(all?.marks)) { s.me = undefined; return; } // out of reach: stay on this device, and ask again on the next Page
    takeTicks(gameId, me, marksIn(all.marks));
    takeLinks(gameId, me, all.links);
    s.heard = true;
    void send(gameId);
  });
}
/** Signed out, or looking as a visitor: what changes from here on waits for the next sign-in. */
function leave(gameId: string) {
  const s = storeOf(gameId);
  s.me = undefined;
  s.heard = false;
}

/** A refusal the player can do something about. Anything else (no signal) is sent again later, and needs no words. */
const refusal = (message: string) => (/slow down|that.s all it can keep|take some apart/i.test(message) ? message : null);

/** Sends what the account hasn't been told, once it has answered. What fails stays for the next time, and neither kind waits for the
 *  other: a refused mark must not keep links from the account. */
function send(gameId: string): Promise<Said> {
  const s = storeOf(gameId);
  const go = async (): Promise<Said> => {
    const db = browserClient(), me = s.me;
    if (!db || !me || !s.heard) return NOTHING_SAID;
    // Asked before each call and after it: a call made as someone else says nothing of what this account has.
    const still = () => s.me === me && whose() === me;
    const got = (kind: Kind, add: string[], drop: string[]) => setUnsent(gameId, kind, me, sent(unsentOf(gameId, kind, me), add, drop));
    const sendMarks = async () => {
      // A few to take away at a time: their names go in the address.
      for (const { add, drop } of calls(unsentOf(gameId, 'ticks', me), { add: 500, drop: 40 })) {
        if (!still()) return null;
        if (drop.length) {
          const { error } = await db.from('player_marks').delete().eq('profile_id', me).eq('game_id', gameId).in('mark', drop);
          if (error) return refusal(error.message);
          if (!still()) return null;
          got('ticks', [], drop);
          continue;
        }
        const { error } = await db.from('player_marks').upsert(add.map((mark) => ({ profile_id: me, game_id: gameId, mark })), { onConflict: 'profile_id,game_id,mark', ignoreDuplicates: true });
        if (error) return refusal(error.message);
        if (!still()) return null;
        got('ticks', add, []);
      }
      return null;
    };
    const sendLinks = async () => {
      for (const { add, drop } of calls(unsentOf(gameId, 'links', me), { add: 200, drop: 200, longest: Infinity })) {
        if (!still()) return null;
        const { data, error } = await db.rpc('save_links', { g: gameId, adds: add.map(linkFrom), drops: drop.map(linkFrom) });
        if (error) return refusal(error.message);
        if (!still()) return null;
        got('links', add, drop);
        takeLinks(gameId, me, data);
      }
      return null;
    };
    return { ticks: await sendMarks().catch(() => null), links: await sendLinks().catch(() => null) };
  };
  const work = s.work.then(go).catch(() => NOTHING_SAID);
  s.work = work;
  return work;
}

// ------------------------------------------------------------------ Changing it

function setMark(gameId: string, id: string, on: boolean) {
  load(gameId);
  const s = storeOf(gameId), next = new Set(s.ticks);
  if (on) next.add(id); else next.delete(id);
  setTicks(gameId, next);
  noteFor(gameId, 'ticks', id, on);
}
/** Flips one. Resolves to words when the account wouldn't take it. */
const flip = (gameId: string, id: string) => { load(gameId); setMark(gameId, id, !storeOf(gameId).ticks.has(id)); return send(gameId).then((said) => said.ticks); };

/** Throws marks away for good, here and in the account: ones from days gone by, in a list that starts over (usePeriod.ts). */
export function dropTicks(gameId: string, marks: string[]) {
  const s = storeOf(gameId), gone = new Set(marks.filter((m) => s.ticks.has(m)));
  if (!gone.size) return;
  setTicks(gameId, new Set([...s.ticks].filter((t) => !gone.has(t))));
  for (const m of gone) noteFor(gameId, 'ticks', m, false);
  void send(gameId);
}

/** Puts two entries together, or takes them apart. Here at once; resolves to words when it couldn't be kept. */
export async function setLink(gameId: string, link: Link, on: boolean): Promise<string | null> {
  load(gameId);
  const s = storeOf(gameId), id = linkId(link);
  if (s.links.has(id) === on) return null;
  if (on && s.links.size >= MOST_LINKS) return LINKS_FULL;
  const next = new Map(s.links);
  if (on) next.set(id, link); else next.delete(id);
  setLinks(gameId, next);
  noteFor(gameId, 'links', id, on);
  return (await send(gameId)).links;
}
export const linksNow = (gameId: string) => { load(gameId); return storeOf(gameId).links; };

// ------------------------------------------------------------------ Reading it

function useMine(gameId: string) {
  const me = useVillager(), id = me === null ? null : me?.id;
  useLayoutEffect(() => { if (gameId) load(gameId); }, [gameId]);
  useEffect(() => { if (!gameId) return; if (id) join(gameId, id); else if (id === null) leave(gameId); }, [gameId, id]);
}
const listen = (gameId: string) => (cb: () => void) => { const s = storeOf(gameId); s.listeners.add(cb); return () => { s.listeners.delete(cb); }; };

export function useTicks(gameId: string) {
  useMine(gameId);
  const subscribe = useCallback((cb: () => void) => listen(gameId)(cb), [gameId]);
  const ticks = useSyncExternalStore(subscribe, () => storeOf(gameId).ticks, () => NO_TICKS);
  const toggle = useCallback((id: string) => flip(gameId, id), [gameId]);
  return [ticks, toggle] as const;
}
/** What's been put together in a game. Read with the marks, by whoever uses those. */
export function useLinks(gameId: string) {
  const subscribe = useCallback((cb: () => void) => listen(gameId)(cb), [gameId]);
  return useSyncExternalStore(subscribe, () => storeOf(gameId).links, () => NO_LINKS);
}
