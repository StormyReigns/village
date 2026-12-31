import type { Block, Entry } from '@/data/pages';
import { setInIndex, setInPlan, setInSaved, type Left, type PartyPlace, type SavedMember } from '@/lib/my-play';
import { readPartyIndex, toSaved, type PartyIndex, type Plan } from '@/lib/planner';
import { browserClient } from '@/lib/supabase/browser';

// Putting a unit in a party, or taking them out, from anywhere in the app (docs/blocks/my-play.md). The Party Page's own way is
// usePlan.ts: it reads what this keeps, and what this can't send (a plan with builds the account hasn't got yet) it sends when it next
// opens. Here only the one unit changes; the rest of the plan stays as it's stored, since a unit's Page hasn't the classes and items to read it by.

export const partyIndexKey = (gameId: string) => `village:${gameId}:party`;
/** The marks changed. */
export const PARTY_EVENT = 'village-party';
/** A plan on this device changed from outside its Planner. */
export const PLAN_EVENT = 'village-plan';

type Kept = Plan & { at: number };
const planStore = (gameId: string, planner: string) => `village:${gameId}:plan:${planner}`;
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
const plansOf = (gameId: string, planner: string) => (read(planStore(gameId, planner)) ?? {}) as Record<string, Kept>;

// The index, as one value every mark reads. Parsed again only when its text changed.
const parsed = new Map<string, { text: string | null; index: PartyIndex | null }>();
export function partyIndex(gameId: string): PartyIndex | null {
  let text: string | null = null;
  try { text = localStorage.getItem(partyIndexKey(gameId)); } catch { /* storage unavailable */ }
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
  return () => { window.removeEventListener(PARTY_EVENT, cb); window.removeEventListener('storage', cb); };
}
function writeIndex(gameId: string, index: PartyIndex) {
  write(partyIndexKey(gameId), index);
  window.dispatchEvent(new Event(PARTY_EVENT));
}

// ------------------------------------------------------------------ The account's copy

interface Row { party: SavedMember[]; at: number }
const rows = new Map<string, Promise<Map<string, Row>>>();

/** The account's parties of a Planner: asked when a menu that needs them opens, and again only when this device has a newer one. */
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
/** The account's party for a run, when it's the one that counts: this device has none, or an older one. */
async function theirs(gameId: string, planner: string, run: string, me: string): Promise<Row | null> {
  const mine = plansOf(gameId, planner)[run]?.at ?? -1;
  let row = (await accountRows(gameId, planner, me)).get(run);
  // Changed on the Party Page since it was asked for.
  if (row && row.at < mine) row = (await accountRows(gameId, planner, me, true)).get(run);
  return row && row.at >= mine ? row : null;
}

/** Signed in, a menu opened: this device's marks take the account's parties where those are newer (made on another device). */
export async function catchUp(gameId: string, place: PartyPlace, block: Block, runs: string[], me: string) {
  if (!browserClient()) return;
  const idOf = new Map(block.entries.flatMap((e) => (e.ref ? [[e.ref.card, `${block.id}.${e.id}`] as const] : [])));
  for (const run of runs) {
    const row = await theirs(gameId, place.planner, run, me);
    if (!row) continue;
    const members = row.party.flatMap((m) => idOf.get(m.card) ?? []);
    const index = partyIndex(gameId), here = index?.byRoute[run];
    if ((here?.members ?? []).join() === members.join()) continue;
    writeIndex(gameId, { href: index?.href ?? place.href, byRoute: { ...index?.byRoute, [run]: { items: {}, bands: {}, ...here, members } } });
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
  const { gameId, place, run, block, entry, on, me } = o, key = `${block.id}.${entry.id}`, stash = `${gameId}|${place.planner}|${run}|${entry.id}`;
  const mark = (now: boolean) => {
    const r = setInIndex(partyIndex(gameId), place.href, run, key, entry.name, now, leftBehind.get(stash));
    if (!now) leftBehind.set(stash, { at: 0, ...leftBehind.get(stash), ...r.left });
    writeIndex(gameId, r.index);
  };
  const full = `Your party is full (${place.size}). Take someone out first.`;
  mark(on);
  const work = queue.then(async () => {
    const db = me ? browserClient() : null, card = entry.ref?.card;
    const row = db ? await theirs(gameId, place.planner, run, me!) : null;
    const save = async (party: unknown) => {
      const { error } = await db!.rpc('save_party_plan', { g: gameId, b: place.planner, r: run, p: { party } });
      if (error) throw new Error(error.message);
    };
    // The account's copy first: if it can't be saved, nothing here changes.
    if (row && card) {
      const next = setInSaved(row.party, card, on, place.size, leftBehind.get(stash)?.saved);
      if (next.full) throw new Error(full);
      if (next.party !== row.party) {
        await save(next.party);
        if (next.left) leftBehind.set(stash, { at: 0, ...leftBehind.get(stash), saved: next.left });
        row.party = next.party;
        row.at = Math.max(Date.now(), row.at);
      }
    }
    const store = plansOf(gameId, place.planner), mine = store[run];
    // Only in the account so far: the Party Page brings it here whole, with its classes and gear.
    if (row && !mine) return null;
    const next = setInPlan(mine ?? { party: [], at: 0 }, entry.id, on, place.size, leftBehind.get(stash));
    if (next.full) throw new Error(full);
    if (next.left) leftBehind.set(stash, { ...leftBehind.get(stash), ...next.left });
    // An older copy than the account's stays the older one.
    const kept: Kept = { ...next.plan, at: row ? mine!.at : Date.now() };
    // New to the account, and nothing in it but who's in: it can go now. One with builds waits for the Party Page, which can read them.
    if (db && !row && block.entries.length && !Object.keys(kept.builds ?? {}).length) {
      await save(toSaved(kept, { roster: (id) => block.entries.find((e) => e.id === id)?.ref?.card }).party);
      await accountRows(gameId, place.planner, me!, true).catch(() => {});
    }
    write(planStore(gameId, place.planner), { ...store, [run]: kept });
    window.dispatchEvent(new Event(PLAN_EVENT));
    return null;
  }).then(() => {
    // Back in: what was kept for them is theirs again, unless they were taken out once more meanwhile.
    if (on && partyIndex(gameId)?.byRoute[run]?.members.includes(key)) leftBehind.delete(stash);
    return null;
  }, (e: unknown) => {
    mark(!on);
    const said = e instanceof Error ? e.message : '';
    return /party is full|slow down/i.test(said) ? said : 'Couldn’t save that. Check your connection and try again.';
  });
  queue = work;
  return work;
}
