import { rising, RISING_DAYS, type Activity } from './forum.ts';

// "What's happening" on the new home (Builds 37, 37b and 45, docs/home.md): conversation first, and what was just built in a
// smaller strip under it. Which ones, in what order, and how much of each; drawn by src/components/home/HomeFeed.tsx.

export const FEED = {
  /** Conversations at most. Each shows its talk, so four are about as long as eight titles were (Build 45). */
  rows: 4,
  /** The latest messages a card shows: the one that leads, one people are talking in, any other. */
  lead: 5, live: 3, calm: 2,
  /** "4 talking": from this many people, who spoke within this long. */
  talkers: 2, talkingMs: 24 * 3600000,
  /** With fewer real ones than this the feed is quiet: it's filled up to here, and has a way in to ask something. */
  quiet: 4,
  /** Starter threads nobody has answered yet, at most. */
  starters: 3,
  /** "Ask something about …", at most. */
  asks: 2,
  /** Builds in the strip at most, and always fewer than the conversations when there are two or more. */
  built: 4,
} as const;

export interface FeedThread extends Activity { id: number; title: string; place: { scope: string; game?: string }; author: { id: string } }
export interface FeedBuild { game: string; page: string; at: string }

/** Made-up villagers (Build 34, scripts/seed.ts): their ids start with this. Only staff are given what they wrote. */
const SEED_ID = '5eed0000-0000-4000-8000-';
const time = (at: string) => new Date(at).getTime();

/** A few starters with different titles: a different question from each game before a second from any. */
function starters<T extends FeedThread>(threads: T[], games: string[], max: number): T[] {
  const of = games.map((g) => threads.filter((t) => t.place.game === g).sort((a, b) => b.id - a.id)).filter((l) => l.length);
  const out: T[] = [];
  for (let round = 0; round < Math.max(0, ...of.map((l) => l.length)); round++) {
    of.forEach((list, i) => {
      const t = list[(round + i) % list.length];
      if (round < list.length && out.length < max && !out.some((x) => x.title === t.title)) out.push(t);
    });
  }
  return out;
}

/**
 * The conversations, in listed games' forums, from the last days: the busiest (Rising) leads, whichever game it's in, then
 * your games' first. When they're few,
 * the latest older ones, then the pinned starters nobody has answered yet, then the seed: real talk always ranks above both.
 */
export function homeChat<T extends FeedThread>(threads: T[], pins: number[], yours: string[], listed: string[], now = Date.now()): { rows: T[]; quiet: boolean } {
  const mine = (t: T) => (yours.includes(t.place.game!) ? 0 : 1);
  const here = threads.filter((t) => t.place.scope === 'game' && listed.includes(t.place.game ?? ''));
  const seed = here.filter((t) => t.author.id.startsWith(SEED_ID)), waiting = here.filter((t) => pins.includes(t.id) && !t.replies);
  const real = here.filter((t) => !seed.includes(t) && !waiting.includes(t));
  const lately = (t: T) => now - time(t.lastAt) < RISING_DAYS * 86400000;
  const [busiest, ...others] = rising(real.filter(lately), Infinity, now);
  const active = busiest ? [busiest, ...others.sort((a, b) => mine(a) - mine(b))] : [];
  const older = real.filter((t) => !lately(t)).sort((a, b) => mine(a) - mine(b) || time(b.lastAt) - time(a.lastAt));
  const rows = active.slice(0, FEED.rows);
  const fill = (more: T[]) => { rows.push(...more.slice(0, Math.max(0, FEED.quiet - rows.length))); };
  fill(older);
  const quiet = rows.length < FEED.quiet;
  fill(starters(waiting, [...yours.filter((g) => listed.includes(g)), ...listed.filter((g) => !yours.includes(g))], FEED.starters));
  fill(rising(seed, Infinity, now).sort((a, b) => mine(a) - mine(b)));
  return { rows, quiet };
}

/** Every conversation some reader's feed could show, whichever games are theirs: the one answer everyone signed out gets holds these
 *  (src/lib/front-answer.ts), and each browser then picks its own from them with homeChat. */
export function feedCandidates<T extends FeedThread>(threads: T[], pins: number[], listed: string[], now = Date.now()): T[] {
  const any = new Set([[], ...listed.map((g) => [g])].flatMap((yours) => homeChat(threads, pins, yours, listed, now).rows));
  // Which starters show turns on how many there are.
  return threads.filter((t) => any.has(t) || (pins.includes(t.id) && !t.replies && listed.includes(t.place.game ?? '')));
}

/** The strip's builds: your games' first, then the newest of each Page before a second from any, so a big batch on one Page
 *  isn't all there is. `rows`: how many conversations are above it. */
export function homeBuilds<B extends FeedBuild>(builds: B[], yours: string[], listed: string[], rows: number): B[] {
  const mine = (b: B) => (yours.includes(b.game) ? 0 : 1);
  const seen = new Map<string, number>();
  const nth = new Map(builds.filter((b) => listed.includes(b.game)).sort((a, b) => time(b.at) - time(a.at)).map((b) => {
    const page = `${b.game}/${b.page}`, n = seen.get(page) ?? 0;
    seen.set(page, n + 1);
    return [b, n];
  }));
  return [...nth.keys()].sort((a, b) => mine(a) - mine(b) || nth.get(a)! - nth.get(b)! || time(b.at) - time(a.at))
    .slice(0, rows ? Math.min(FEED.built, Math.max(1, rows - 1)) : 2);
}

/** Who has spoken in the last day, the latest first; nobody when it's only one person. */
export function talking<P extends { id: string }>(said: { author: P; createdAt: string }[], now = Date.now()): P[] {
  const people = new Map<string, P>();
  for (const m of [...said].sort((a, b) => time(b.createdAt) - time(a.createdAt))) {
    if (now - time(m.createdAt) < FEED.talkingMs && !people.has(m.author.id)) people.set(m.author.id, m.author);
  }
  return people.size >= FEED.talkers ? [...people.values()] : [];
}
/** How many of its latest messages a card shows: one fewer where the post holds something to see, except in the one that leads. */
export const messagesShown = (leads: boolean, talkers: number, holds = false): number => (leads ? FEED.lead : (talkers ? FEED.live : FEED.calm) - (holds ? 1 : 0));
