import type { Block, Entry } from '@/data/pages';
import { classInPlan, classInSaved, gearInPlan, gearInSaved, itemInIndex, setInIndex, setInPlan, setInSaved, type Left, type PartyPlace, type PlaceSlot, type SavedMember, type TakenStep } from '@/lib/my-play';
import { readPartyIndex, toSaved, type PartyIndex, type Plan } from '@/lib/planner';
import type { Named } from '@/lib/together';
import { browserClient } from '@/lib/supabase/browser';
import { shelfKey, type KeptParty } from '@/lib/shelf';
import { onWhose, whose } from '@/lib/whose';

// Putting a unit in a party, taking them out, or giving them an item, from anywhere in the app (docs/blocks/my-play.md). The Party Page's own way is
// usePlan.ts: it reads what this keeps, and what this can't send (a plan with builds the account hasn't got yet) it sends when it next
// opens. Here only the one unit changes; the rest of the plan stays as it's stored, since a unit's Page hasn't the classes and items to read it by.

// Both are kept per account, and once for what's made signed out (src/lib/shelf.ts). A change stays with whoever made it, though they sign out meanwhile.
export const partyIndexKey = (gameId: string, of: string | null) => shelfKey(`village:${gameId}:party`, of);
/** The marks changed. */
export const PARTY_EVENT = 'village-party';
/** A plan on this device changed from outside its Planner. */
export const PLAN_EVENT = 'village-plan';

type Kept = Plan & KeptParty;
export const planStore = (gameId: string, planner: string, of: string | null) => shelfKey(`village:${gameId}:plan:${planner}`, of);
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
const plansOf = (gameId: string, planner: string, of: string | null) => (read(planStore(gameId, planner, of)) ?? {}) as Record<string, Kept>;

// The index, as one value every mark reads. Parsed again only when its text changed.
const parsed = new Map<string, { text: string | null; index: PartyIndex | null }>();
export function partyIndex(gameId: string, of = whose()): PartyIndex | null {
  let text: string | null = null;
  try { text = localStorage.getItem(partyIndexKey(gameId, of)); } catch { /* storage unavailable */ }
  const had = parsed.get(gameId);
  if (had && had.text === text) return had.index;
  let index: PartyIndex | null = null;
  try { index = readPartyIndex(JSON.parse(text ?? 'null')); } catch { /* not one */ }
  parsed.set(gameId, { text, index });
  return index;
}
export function onPartyIndex(cb: () => void) {
  window.addEventListener(PARTY_EVENT, cb);
  window.addEventListener('storage', cb);
  const off = onWhose(cb);
  return () => { off(); window.removeEventListener(PARTY_EVENT, cb); window.removeEventListener('storage', cb); };
}
function writeIndex(gameId: string, of: string | null, index: PartyIndex) {
  write(partyIndexKey(gameId, of), index);
  window.dispatchEvent(new Event(PARTY_EVENT));
}

// ------------------------------------------------------------------ The account's copy

/** Someone else signed in while a change was on its way: it isn't theirs to save. */
const stillMe = (me: string) => { if (whose() !== me) throw new Error('someone else'); };

interface Row { party: SavedMember[]; at: number }
const rows = new Map<string, Promise<Map<string, Row>>>();

/** The account's parties of a Planner: asked when a menu that needs them opens, and `again` before every change, since a save sends the
 *  whole party and another device may have changed it since. */
function accountRows(gameId: string, planner: string, me: string, again = false) {
  const key = `${me}|${gameId}|${planner}`;
  let p = again ? undefined : rows.get(key);
  if (!p) {
    p = (async () => {
      const { data, error } = await browserClient()!.from('party_plans').select('route, plan, updated_at').eq('game_id', gameId).eq('block_key', planner);
      if (error) throw new Error(error.message);
      return new Map((data ?? []).map((r) => {
        const party = (r.plan as { party?: unknown } | null)?.party;
        return [r.route as string, { party: (Array.isArray(party) ? party : []) as SavedMember[], at: Date.parse(r.updated_at as string) || 0 }];
      }));
    })();
    p.catch(() => { if (rows.get(key) === p) rows.delete(key); });
    rows.set(key, p);
  }
  return p;
}
/** The account's party for a run, when it's the one that counts: this device has none, or an older one. `now`: as it is this moment. */
async function theirs(gameId: string, planner: string, run: string, me: string, now = false): Promise<Row | null> {
  const kept = plansOf(gameId, planner, me)[run], mine = kept?.at ?? -1;
  let row = (await accountRows(gameId, planner, me, now)).get(run);
  // This one was made signed out: it only fills a run the account has nothing in.
  if (kept?.out) return row?.party.length ? row : null;
  // Changed on the Party Page since it was asked for.
  if (!now && row && row.at < mine) row = (await accountRows(gameId, planner, me, true)).get(run);
  return row && row.at >= mine ? row : null;
}

/** Signed in, a menu opened: this device's marks take the account's parties where those are newer (made on another device). */
export async function catchUp(gameId: string, place: PartyPlace, block: Block, runs: string[], me: string) {
  if (!browserClient()) return;
  const idOf = new Map(block.entries.flatMap((e) => (e.ref ? [[e.ref.card, `${block.id}.${e.id}`] as const] : [])));
  for (const run of runs) {
    const row = await theirs(gameId, place.planner, run, me);
    if (!row || whose() !== me) continue;
    const members = row.party.flatMap((m) => idOf.get(m.card) ?? []);
    const index = partyIndex(gameId), here = index?.byRoute[run];
    if ((here?.members ?? []).join() === members.join()) continue;
    writeIndex(gameId, me, { href: index?.href ?? place.href, byRoute: { ...index?.byRoute, [run]: { items: {}, bands: {}, ...here, members } } });
  }
}

// ------------------------------------------------------------------ The change

/** What was taken out this visit, so putting them back brings their plan with them. */
const leftBehind = new Map<string, Left & { saved?: { at: number; member: SavedMember } }>();
let queue: Promise<unknown> = Promise.resolve();

/**
 * Puts a unit in a party or takes them out. The marks change at once; the plan follows, on this device and in the account. Resolves to
 * words when it couldn't be done, and then the marks are back as they were.
 */
export function setMember(o: { gameId: string; place: PartyPlace; run: string; block: Block; entry: Entry; on: boolean; me?: string }): Promise<string | null> {
  const { gameId, place, run, block, entry, on, me } = o, of = whose(), key = `${block.id}.${entry.id}`, stash = `${of}|${gameId}|${place.planner}|${run}|${entry.id}`;
  const mark = (now: boolean) => {
    const r = setInIndex(partyIndex(gameId, of), place.href, run, key, entry.name, now, leftBehind.get(stash));
    if (!now) leftBehind.set(stash, { at: 0, ...leftBehind.get(stash), ...r.left });
    writeIndex(gameId, of, r.index);
  };
  const full = `Your party is full (${place.size}). Take someone out first.`;
  mark(on);
  const work = queue.then(async () => {
    const db = me ? browserClient() : null, card = entry.ref?.card;
    const row = db ? await theirs(gameId, place.planner, run, me!, true) : null;
    const save = async (party: unknown) => {
      stillMe(me!);
      const { error } = await db!.rpc('save_party_plan', { g: gameId, b: place.planner, r: run, p: { party } });
      if (error) throw new Error(error.message);
    };
    // The account's copy first: if it can't be saved, nothing here changes.
    if (row && card) {
      const next = setInSaved(row.party, card, on, place.size, leftBehind.get(stash)?.saved, place.slots);
      if (next.full) throw new Error(full);
      if (next.party !== row.party) {
        await save(next.party);
        if (next.left) leftBehind.set(stash, { at: 0, ...leftBehind.get(stash), saved: next.left });
        row.party = next.party;
        row.at = Math.max(Date.now(), row.at);
      }
    }
    const store = plansOf(gameId, place.planner, of), mine = store[run];
    // Only in the account so far: the Party Page brings it here whole, with its classes and gear.
    if (row && !mine) return null;
    const next = setInPlan(mine ?? { party: [], at: 0 }, entry.id, on, place.size, leftBehind.get(stash));
    if (next.full) throw new Error(full);
    if (next.left) leftBehind.set(stash, { ...leftBehind.get(stash), ...next.left });
    // An older copy than the account's stays the older one.
    const kept: Kept = { ...next.plan, at: row ? mine!.at : Date.now(), ...(!of && !mine ? { out: true as const } : {}) };
    // New to the account, and nothing in it but who's in: it can go now. One with builds waits for the Party Page, which can read them.
    if (db && !row && block.entries.length && !Object.keys(kept.builds ?? {}).length) {
      await save(toSaved(kept, { roster: (id) => block.entries.find((e) => e.id === id)?.ref?.card }).party);
      delete kept.out;
      await accountRows(gameId, place.planner, me!, true).catch(() => {});
    }
    write(planStore(gameId, place.planner, of), { ...store, [run]: kept });
    window.dispatchEvent(new Event(PLAN_EVENT));
    return null;
  }).then(() => {
    // Back in: what was kept for them is theirs again, unless they were taken out once more meanwhile.
    if (on && partyIndex(gameId, of)?.byRoute[run]?.members.includes(key)) leftBehind.delete(stash);
    return null;
  }, (e: unknown) => {
    mark(!on);
    const said = e instanceof Error ? e.message : '';
    return /party is full|slow down/i.test(said) ? said : 'Couldn’t save that. Check your connection and try again.';
  });
  queue = work;
  return work;
}

/** Two entries' ids in the database, for the account's copy: a Page has only its own entries' ids, and the search's list has none. */
async function cardsOf(gameId: string, keys: string[]): Promise<string[] | null> {
  const parts = keys.map((k) => k.split('.')), { data, error } = await browserClient()!.from('cards').select('id, block_key, slug').eq('game_id', gameId).in('slug', parts.map(([, slug]) => slug));
  if (error) throw new Error(error.message);
  const ids = parts.map(([b, slug]) => (data ?? []).find((c) => c.block_key === b && c.slug === slug)?.id as string | undefined);
  return ids.every(Boolean) ? ids as string[] : null;
}

/** Classes taken out this visit, by whose and in which plan, so Undo puts them back as they were. */
const stepsLeft = new Map<string, TakenStep>();

/**
 * An item in a party member's gear, or out of it ("Use with…"); or a class out of their steps, and back in with Undo. `slots`: the ones it fits (slotsFor in src/lib/my-play.ts). The marks
 * change at once. Resolves to false when it isn't gear (they aren't in that party, or there's no room), so it's kept as a link
 * instead, and to words when it couldn't be saved; both times the marks are back as they were. Taking out what isn't there only clears its mark.
 */
export function setGear(o: { gameId: string; place: PartyPlace; run: string; unit: Named; item: Named; slots: PlaceSlot[]; on: boolean; me?: string }): Promise<boolean | string> {
  const { gameId, place, run, unit, item, slots, on, me } = o, of = whose(), [unitId, itemId] = [unit.key, item.key].map((k) => k.slice(k.indexOf('.') + 1));
  const mark = (now: boolean) => { const index = partyIndex(gameId, of); if (index) writeIndex(gameId, of, itemInIndex(index, run, item, unit.name, now)); };
  const was = Boolean(partyIndex(gameId, of)?.byRoute[run]?.items[item.key]?.includes(unit.name));
  const isClass = item.key.slice(0, item.key.indexOf('.')) === place.classes, stash = [of, gameId, place.planner, run, unit.key, item.key].join('|');
  // A class goes in from the Planner, which knows its tier; from here only back to where it was.
  if (isClass && on && !stepsLeft.has(stash)) return Promise.resolve(false);
  const left = on ? stepsLeft.get(stash) : undefined;
  mark(on);
  const work = queue.then(async () => {
    const db = me ? browserClient() : null, row = db ? await theirs(gameId, place.planner, run, me!, true) : null;
    let done = false;
    // The account's copy first, as with a unit.
    if (row) {
      const ids = await cardsOf(gameId, [unit.key, item.key]), step = ids && isClass ? classInSaved(row.party, ids[0], ids[1], left) : null;
      const party = isClass ? step?.party : ids && gearInSaved(row.party, ids[0], slots, ids[1], on);
      if (!party) return false;
      if (step && !on) stepsLeft.set(stash, step.left);
      if (party !== row.party) {
        stillMe(me!);
        const { error } = await db!.rpc('save_party_plan', { g: gameId, b: place.planner, r: run, p: { party } });
        if (error) throw new Error(error.message);
        row.party = party;
        row.at = Math.max(Date.now(), row.at);
      }
      done = true;
    }
    const store = plansOf(gameId, place.planner, of), mine = store[run], step = mine && isClass ? classInPlan(mine, unitId, itemId, left) : null;
    const next = isClass ? step?.plan : mine && gearInPlan(mine, unitId, slots, itemId, on);
    if (step && !on) stepsLeft.set(stash, step.left);
    if (!next) return done;
    // Not in the account yet, or newer here: the Party Page sends it when it next opens, since it can read the whole build.
    write(planStore(gameId, place.planner, of), { ...store, [run]: { ...next, at: row ? mine.at : Date.now() } });
    window.dispatchEvent(new Event(PLAN_EVENT));
    return true;
  }).then((done) => { if (!done && on) mark(was); return done; }, (e: unknown) => {
    mark(was);
    const said = e instanceof Error ? e.message : '';
    return /slow down/i.test(said) ? said : 'Couldn’t save that. Check your connection and try again.';
  });
  queue = work;
  return work;
}
