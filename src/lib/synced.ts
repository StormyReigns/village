// A list kept on this device and in the account at once (a player's marks and what they put together: docs/blocks/my-play.md). The
// device remembers what it hasn't told the account yet, so a tick taken away on the phone doesn't come back from a laptop that still has
// it. Plain and tested (synced.test.ts); the storage and the sending are src/components/app/play-store.ts.

/** What this device still has to tell an account. Each account has its own (src/lib/shelf.ts). */
export interface Unsent { add: string[]; drop: string[] }

const without = (list: string[], gone: Iterable<string>) => { const g = new Set(gone); return list.filter((x) => !g.has(x)); };

/** One thing added or taken away. */
export function note(u: Unsent, id: string, on: boolean): Unsent {
  const add = without(u.add, [id]), drop = without(u.drop, [id]);
  return { add: on ? [...add, id] : add, drop: on ? drop : [...drop, id] };
}

/** The account answered with all it has: what's true now, and what's still to be sent. */
export function settle(u: Unsent, account: Iterable<string>): { now: Set<string>; unsent: Unsent } {
  const theirs = new Set(account), now = new Set(theirs);
  for (const x of u.drop) now.delete(x);
  for (const x of u.add) now.add(x);
  return { now, unsent: { add: [...now].filter((x) => !theirs.has(x)), drop: u.drop.filter((x) => theirs.has(x) && !now.has(x)) } };
}

/** The longest mark an account takes. A longer one stays on this device, still unsent, and never holds up the rest. */
const LONGEST = 200;
const lots = (all: string[], size: number) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
/** What's to be sent, in calls the account can take. What goes away has calls of its own, first: at the account's limit an added one is
 *  refused, and a refusal undoes all that came with it. */
export const calls = (u: Unsent, size: { add: number; drop: number; longest?: number }): { add: string[]; drop: string[] }[] =>
  [...lots(u.drop, size.drop).map((drop) => ({ add: [], drop })), ...lots(u.add.filter((x) => x && x.length <= (size.longest ?? LONGEST)), size.add).map((add) => ({ add, drop: [] }))];

/** These got there. One changed back meanwhile is on the other list by now, and stays to be sent. */
export const sent = (u: Unsent, add: string[], drop: string[]): Unsent => ({ add: without(u.add, add), drop: without(u.drop, drop) });

const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
/** As it was stored. With no record, all that's here is still to be sent: that can only add, never take away. */
export function readUnsent(raw: unknown, here: Iterable<string>): Unsent {
  const r = raw as Partial<Unsent> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.add) || !Array.isArray(r.drop)) return { add: [...here], drop: [] };
  return { add: words(r.add), drop: words(r.drop) };
}
