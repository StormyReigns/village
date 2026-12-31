// A list kept on this device and in the account at once (a player's marks and what they put together: docs/blocks/my-play.md). The
// device remembers what it hasn't told the account yet, so a tick taken away on the phone doesn't come back from a laptop that still has
// it. Plain and tested (synced.test.ts); the storage and the sending are src/components/app/play-store.ts.

/** What this device still has to tell an account. */
export interface Unsent {
  /** Whose account it was last matched with. */
  who: string;
  /** Not matched with it yet: what's on the device counts as theirs too. */
  first?: true;
  add: string[];
  drop: string[];
}

/** Signing in: the same account goes on from where it was; another one starts by adding what's here to what it has. */
export const begin = (u: Unsent | null, who: string): Unsent => (u?.who === who ? u : { who, first: true, add: [], drop: [] });

const without = (list: string[], gone: Iterable<string>) => { const g = new Set(gone); return list.filter((x) => !g.has(x)); };

/** One thing added or taken away. Never signed in here: nothing to keep, since signing in sends all there is. */
export function note(u: Unsent | null, id: string, on: boolean): Unsent | null {
  if (!u) return null;
  const add = without(u.add, [id]), drop = without(u.drop, [id]);
  return { ...u, add: on ? [...add, id] : add, drop: on ? drop : [...drop, id] };
}

/** The account answered with all it has: what's true now, and what's still to be sent. */
export function settle(here: Iterable<string>, u: Unsent, account: Iterable<string>): { now: Set<string>; unsent: Unsent } {
  const theirs = new Set(account), now = new Set(u.first ? [...theirs, ...here] : theirs);
  for (const x of u.drop) now.delete(x);
  for (const x of u.add) now.add(x);
  return { now, unsent: { who: u.who, add: [...now].filter((x) => !theirs.has(x)), drop: u.drop.filter((x) => theirs.has(x) && !now.has(x)) } };
}

/** The longest mark an account takes. A longer one stays on this device, still unsent, and never holds up the rest. */
const LONGEST = 200;
const lots = (all: string[], size: number) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
/** What's to be sent, in calls the account can take. What goes away has calls of its own, first: at the account's limit an added one is
 *  refused, and a refusal undoes all that came with it. */
export const calls = (u: Unsent, size: { add: number; drop: number; longest?: number }): { add: string[]; drop: string[] }[] =>
  [...lots(u.drop, size.drop).map((drop) => ({ add: [], drop })), ...lots(u.add.filter((x) => x && x.length <= (size.longest ?? LONGEST)), size.add).map((add) => ({ add, drop: [] }))];

/** These got there. One changed back meanwhile is on the other list by now, and stays to be sent. */
export const sent = (u: Unsent, add: string[], drop: string[]): Unsent => ({ ...u, add: without(u.add, add), drop: without(u.drop, drop) });

const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
/** As it was stored. Anything else is no record, and the next sign-in starts afresh: it can only add, never take away. */
export function readUnsent(raw: unknown): Unsent | null {
  const r = raw as Partial<Unsent> | null;
  if (!r || typeof r !== 'object' || typeof r.who !== 'string' || !r.who) return null;
  return { who: r.who, ...(r.first ? { first: true as const } : {}), add: words(r.add), drop: words(r.drop) };
}
