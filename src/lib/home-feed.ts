import { rising, RISING_DAYS, type Activity } from './forum.ts';

// "What's happening" on the new home (Builds 37, 37b, 45 and 92, docs/home.md): conversation first, more of it as the reader nears the end, and what
// was just built beside or among it. Which ones, in what order, and how much of each; drawn by src/components/home/HomeFeed.tsx.

export const FEED = {
  /** Conversations at a time: at first, and again each time the reader nears the end (Build 92). */
  rows: 8,
  /** Where Just built goes among them when it has no column of its own: after this many. */
  builtAfter: 4,
  /** How many of your games are asked about on their own, signed out. The others' come with everyone's. */
  yours: 4,
  /** An entry's own chat that holds a poll or a picture is at most one card in this many (Build 93), and this many of them in all. */
  chatEvery: 4, chats: 12,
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

export interface FeedThread extends Activity { id: number; title: string; place: { scope: string; game?: string }; author: { id: string }; spoiler?: boolean }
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

const lately = (t: FeedThread, now: number) => now - time(t.lastAt) < RISING_DAYS * 86400000;
const newest = <T extends FeedThread>(threads: T[]) => [...threads].sort((a, b) => time(b.lastAt) - time(a.lastAt) || b.id - a.id);

/** What real talk there is in the listed games' forums, and what only fills a quiet feed. */
function sorted<T extends FeedThread>(threads: T[], pins: number[], listed: string[]) {
  const here = threads.filter((t) => t.place.scope === 'game' && listed.includes(t.place.game ?? ''));
  const seed = here.filter((t) => t.author.id.startsWith(SEED_ID)), waiting = here.filter((t) => pins.includes(t.id) && !t.replies);
  return { seed, waiting, real: here.filter((t) => !seed.includes(t) && !waiting.includes(t)) };
}

/**
 * Every conversation in listed games' forums, in the order they're shown, FEED.rows at a time. The first of them are from the last days: the busiest
 * (Rising) leads, whichever game it's in, then your games' first. After those the newest talk first, your games' recent ones before everyone's, and
 * never a spoiler. When there's little, the pinned starters nobody has answered yet, then the seed: real talk always ranks above both.
 */
export function homeChat<T extends FeedThread>(threads: T[], pins: number[], yours: string[], listed: string[], now = Date.now()): { rows: T[]; quiet: boolean } {
  const mine = (t: T) => (yours.includes(t.place.game!) ? 0 : 1);
  const { seed, waiting, real } = sorted(threads, pins, listed);
  const [busiest, ...others] = rising(real.filter((t) => lately(t, now)), Infinity, now);
  const active = busiest ? [busiest, ...others.sort((a, b) => mine(a) - mine(b))] : [];
  const first = active.slice(0, FEED.rows), rest = newest(real.filter((t) => !t.spoiler && !first.includes(t))), yoursNow = (t: T) => lately(t, now) && !mine(t);
  const rows = [...first, ...rest.filter(yoursNow), ...rest.filter((t) => !yoursNow(t))];
  const fill = (more: T[]) => { rows.push(...more.slice(0, Math.max(0, FEED.quiet - rows.length))); };
  const quiet = rows.length < FEED.quiet;
  fill(starters(waiting, [...yours.filter((g) => listed.includes(g)), ...listed.filter((g) => !yours.includes(g))], FEED.starters));
  fill(rising(seed, Infinity, now).sort((a, b) => mine(a) - mine(b)));
  return { rows, quiet };
}

/** Every conversation some reader's feed could start with, whichever games are theirs: the one answer everyone signed out gets holds these
 *  (src/lib/front-answer.ts), and each browser then picks its own first ones from them with homeChat. */
export function feedCandidates<T extends FeedThread>(threads: T[], pins: number[], listed: string[], now = Date.now()): T[] {
  const any = new Set([[], ...listed.map((g) => [g])].flatMap((yours) => homeChat(threads, pins, yours, listed, now).rows.slice(0, FEED.rows)));
  // Which starters show turns on how many there are.
  return threads.filter((t) => any.has(t) || (pins.includes(t.id) && !t.replies && listed.includes(t.place.game ?? '')));
}

/** The entries' chats a feed may show (Build 93): the newest talk, one from each listed game before a second from any, so a busy one doesn't crowd
 *  the others out. Never a made-up villager's. */
export function chatPicks<T extends FeedThread>(chats: T[], listed: string[]): T[] {
  const nth = new Map<string, number>();
  return newest(chats.filter((c) => listed.includes(c.place.game ?? '') && !c.author.id.startsWith(SEED_ID)))
    .map((c) => { const n = nth.get(c.place.game!) ?? 0; nth.set(c.place.game!, n + 1); return { c, n }; })
    .sort((a, b) => a.n - b.n).slice(0, FEED.chats).map(({ c }) => c);
}
/** Your games' first, then the newest talk. */
export const chatOrder = <T extends FeedThread>(chats: T[], yours: string[]): T[] => newest(chats).sort((a, b) => Number(!yours.includes(a.place.game ?? '')) - Number(!yours.includes(b.place.game ?? '')));

/** Whether the card with this many before it is an entry's chat, when there is one: the second of every four, so a post always leads. */
const chatsTurn = (before: number) => before % FEED.chatEvery === 1;
/** The posts with the chats in their places among them. */
export function withChats<T>(posts: T[], chats: T[]): T[] {
  const out: T[] = [], left = [...chats];
  for (const p of posts) { out.push(p); if (left.length && chatsTurn(out.length)) out.push(left.shift()!); }
  return out;
}

/** What comes after those, for everyone signed out (Build 92): one list, the same for every reader, handed out FEED.rows at a time. `game`: only
 *  that game's from the last days, for whoever's game it is. */
export function feedAfter<T extends FeedThread>(threads: T[], pins: number[], listed: string[], game?: string, now = Date.now()): T[] {
  const first = new Set(feedCandidates(threads, pins, listed, now));
  return newest(sorted(threads, pins, listed).real.filter((t) => !t.spoiler && !first.has(t) && (!game || (t.place.game === game && lately(t, now)))));
}

/** A part of those lists: which, and its how manieth page, from 1. */
export interface FeedPart { game?: string; page: number }
/** The database's list ends at 400 posts, so no part is further on than this. */
export const FEED_PAGES = 50;

/**
 * Hands out what follows the first conversations, FEED.rows at a time, in homeChat's order. `pool`: what this browser has already and hasn't drawn.
 * `ask`: signed out, the next part of a list everyone shares; without it the pool is all there is. Each part is as old as when it was asked for, so a
 * post may come twice: it's drawn once. `chats`: the entries' chats not drawn yet, which take their places among them. Throws when nothing more could be had, and can then be asked again.
 */
export function feedPager<T extends FeedThread>(pool: T[], yours: string[], drawn: Iterable<number>, ask?: (part: FeedPart) => Promise<T[]>, now = Date.now(), chats: T[] = []) {
  interface List { game?: string; page: number; held: T[]; over: boolean }
  const list = (game?: string): List => ({ game, page: 0, held: [], over: !ask });
  const had = new Set(drawn), waiting = [...chats], left = newest(pool.filter((t) => !t.spoiler)), yoursNow = (t: T) => lately(t, now) && yours.includes(t.place.game ?? '');
  const own = (held: T[]): List => ({ page: 0, held, over: true });
  /** Your games' recent ones, then everyone's. */
  const turns = [[own(left.filter(yoursNow)), ...(ask ? yours.slice(0, FEED.yours).map(list) : [])], [own(left.filter((t) => !yoursNow(t))), list()]];
  const fill = (lists: List[]) => Promise.all(lists.filter((l) => !l.over && !l.held.length).map(async (l) => {
    l.held = await ask!({ ...(l.game && { game: l.game }), page: l.page + 1 });
    l.page += 1;
    l.over = l.held.length < FEED.rows || l.page >= FEED_PAGES;
  }));
  return async (): Promise<{ rows: T[]; over: boolean }> => {
    const rows: T[] = [];
    const add = (t: T) => { had.add(t.id); rows.push(t); };
    try {
      for (const lists of turns) {
        while (rows.length < FEED.rows) {
          // Every card there is so far has its number in `had`, so that's how many come before this one.
          if (waiting.length && chatsTurn(had.size)) { add(waiting.shift()!); continue; }
          await fill(lists);
          const from = lists.filter((l) => l.held.length);
          if (!from.length) { if (lists.every((l) => l.over)) break; continue; }
          const t = from.reduce((a, b) => (time(b.held[0].lastAt) > time(a.held[0].lastAt) ? b : a)).held.shift()!;
          if (had.has(t.id)) continue;
          add(t);
        }
      }
    } catch (e) {
      if (!rows.length) throw e;
      return { rows, over: false };
    }
    return { rows, over: turns.flat().every((l) => l.over && !l.held.length) };
  };
}

/** The strip's builds: your games' first, then the newest of each Page before a second from any, so a big batch on one Page
 *  isn't all there is. `rows`: how many conversations the feed starts with. */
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
