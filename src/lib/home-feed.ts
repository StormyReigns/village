import { rising, RISING_DAYS, type Activity } from './forum.ts';

// "What's happening" on the new home (Build 37, docs/home.md): busy threads and fresh builds in one list. Which ones, and
// in what order; drawn by src/components/home/HomeFeed.tsx.

export const FEED = {
  /** Rows before "More in the forums". */
  rows: 10,
  /** Of those, threads when there's plenty of both. Either kind fills what the other is short of. */
  threads: 6,
} as const;

export interface FeedThread extends Activity { place: { scope: string; game?: string } }
export interface FeedBuild { game: string; at: string }
export type FeedRow<T, B> = { kind: 'thread'; at: string; game: string; item: T } | { kind: 'build'; at: string; game: string; item: B };

/**
 * The busiest threads (Rising, over its last days) and the newest builds, in listed games. Your games' come first, both
 * in what's picked and in the list; then the newest activity.
 */
export function homeFeed<T extends FeedThread, B extends FeedBuild>(threads: T[], builds: B[], yours: string[], listed: string[], now = Date.now()): FeedRow<T, B>[] {
  const mine = (r: { game: string }) => (yours.includes(r.game) ? 0 : 1);
  const lately = (at: string) => now - new Date(at).getTime() < RISING_DAYS * 86400000;
  const talk = rising(threads.filter((t) => t.place.scope === 'game' && listed.includes(t.place.game ?? '') && lately(t.lastAt)), Infinity, now)
    .map((item): FeedRow<T, B> => ({ kind: 'thread', at: item.lastAt, game: item.place.game!, item })).sort((a, b) => mine(a) - mine(b));
  const newest = (a: { at: string }, b: { at: string }) => new Date(b.at).getTime() - new Date(a.at).getTime();
  const built = builds.filter((b) => listed.includes(b.game))
    .map((item): FeedRow<T, B> => ({ kind: 'build', at: item.at, game: item.game, item })).sort((a, b) => mine(a) - mine(b) || newest(a, b));
  const n = Math.min(talk.length, Math.max(FEED.threads, FEED.rows - built.length));
  return [...talk.slice(0, n), ...built.slice(0, FEED.rows - n)].sort((a, b) => mine(a) - mine(b) || newest(a, b));
}
