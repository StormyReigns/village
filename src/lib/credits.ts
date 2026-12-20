// Credit for the people who build Village and the creators it features (docs/rewards.md): who built an
// entry and how to say it, a game's builders and creators for its credits page, the note a moderator
// sends a featured creator, and which Market Day's thanks to show. Kept apart from the components so
// it can be tested.

import type { Credit } from './just-built.ts';
import { avatarOf } from './avatar.ts';

interface Person { display_name?: string | null; username?: string | null; picture?: string | null; avatar_url?: string | null }
const personOf = (a: Person | Person[] | null | undefined) => (Array.isArray(a) ? a[0] : a) ?? null;

/** A published Draft as credits read it. */
export interface CreditRow {
  author_id: string;
  action?: string | null;
  decided_at: string | null;
  author?: Person | Person[] | null;
}

const creditOf = (r: CreditRow): Credit => {
  const p = personOf(r.author);
  return { name: p?.display_name || p?.username || 'a villager', ...(p?.username ? { username: p.username } : {}) };
};

/** Everyone whose change to an entry reached the app, the latest first, each once. Removals aren't building it. */
export function cardBuilders(rows: CreditRow[]): Credit[] {
  const seen = new Map<string, Credit>();
  const sorted = rows.filter((r) => r.action !== 'remove').sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''));
  for (const r of sorted) if (!seen.has(r.author_id)) seen.set(r.author_id, { id: r.author_id, ...creditOf(r) });
  return [...seen.values()];
}

/**
 * "Ana", "Ana and Ben", "Ana, Ben and 3 more": the names to show, and how many more there are. One
 * extra name is shown rather than "and 1 more".
 */
export function namesShown(credits: Credit[], max = 2): { names: Credit[]; more: number } {
  if (credits.length <= max + 1) return { names: credits, more: 0 };
  return { names: credits.slice(0, max), more: credits.length - max };
}

/** The same as words: "Ana, Ben and 3 more". Empty when nobody's credited. */
export function builtByWords(credits: Credit[], max = 2): string {
  const { names, more } = namesShown(credits, max);
  const list = names.map((c) => c.name);
  if (!list.length) return '';
  if (more > 0) return `${list.join(', ')} and ${more} more`;
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** One builder on a game's credits page. */
export interface GameBuilder extends Credit { id: string; changes: number; first: string; founding?: number; avatar?: string | null }

/** A game's builders, most changes first (then whoever started first). Removals count, as they do for titles. */
export function gameBuilders(rows: CreditRow[], founding: Map<string, number> = new Map()): GameBuilder[] {
  const by = new Map<string, GameBuilder>();
  for (const r of rows) {
    const at = r.decided_at ?? '';
    const b = by.get(r.author_id);
    if (b) { b.changes += 1; if (at && (!b.first || at < b.first)) b.first = at; continue; }
    const f = founding.get(r.author_id);
    by.set(r.author_id, { id: r.author_id, ...creditOf(r), changes: 1, first: at, ...(f ? { founding: f } : {}), avatar: avatarOf(personOf(r.author)) });
  }
  return [...by.values()].sort((a, b) => b.changes - a.changes || a.first.localeCompare(b.first));
}

/** A video featured on an entry, with its creator as YouTube names them. */
export interface FeaturedVideo { youtubeId: string; title: string; channel: string; channelUrl: string | null; entry?: { name: string; href: string } }

/** One creator on a credits page, and every video of theirs in the app. */
export interface Creator { key: string; channel: string; channelUrl: string | null; videos: FeaturedVideo[] }

/** The anchor for a creator on the credits page: their handle or channel id when YouTube gives one, else their name. */
export function creatorKey(channel: string, channelUrl: string | null): string {
  const tail = channelUrl?.replace(/\/+$/, '').split('/').pop() ?? '';
  const base = (tail || channel).replace(/^@/, '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `creator-${base.slice(0, 48) || 'unnamed'}`;
}

/** Videos grouped by creator, the creators with the most videos first, then A to Z. */
export function creatorsOf(videos: FeaturedVideo[]): Creator[] {
  const by = new Map<string, Creator>();
  for (const v of videos) {
    const key = creatorKey(v.channel, v.channelUrl);
    const c = by.get(key) ?? { key, channel: v.channel, channelUrl: v.channelUrl, videos: [] };
    if (!c.videos.some((x) => x.youtubeId === v.youtubeId && x.entry?.href === v.entry?.href)) c.videos.push(v);
    by.set(key, c);
  }
  return [...by.values()].sort((a, b) => b.videos.length - a.videos.length || a.channel.localeCompare(b.channel));
}

/**
 * The thank-you note a moderator sends a featured creator (by YouTube comment, email or a DM; Village
 * can't message them). It says where they're credited, and how to have it taken down.
 */
export function creatorNote({ creator, game, url }: { creator: Creator; game: string; url: string }): string {
  const v = creator.videos[0];
  const what = creator.videos.length === 1
    ? `your video “${v.title}”${v.entry ? ` is featured on ${v.entry.name}` : ' is featured'}`
    : `${creator.videos.length} of your videos are featured`;
  return [
    `Hi ${creator.channel}! Thanks for your videos. ${what[0].toUpperCase()}${what.slice(1)} in the ${game} app on Village, a free fan-made companion app built by players.`,
    `You're credited here, with a link to your channel: ${url}`,
    `If you'd rather it weren't there, just reply and we'll take it down.`,
  ].join('\n\n');
}

/** A builder thanked on a Market Day. */
export interface Thanked extends Credit { id: string; game: string; changes: number; place: number; founding?: number; avatar?: string | null }

/** A Market Day's thanks: the day (a Sunday, YYYY-MM-DD) and its builders. */
export interface MarketDayThanks { day: string; builders: Thanked[] }

/**
 * Which Market Day to thank on the front page: the newest one kept, if it's from the last three weeks
 * (an older one would read as a quiet village). `today` is YYYY-MM-DD, worked out in the browser. A Builders
 * page's "This week" passes 8: the Market Day just past.
 */
export function thanksToShow(days: MarketDayThanks[], today: string, maxDays = 21): MarketDayThanks | null {
  const newest = [...days].sort((a, b) => b.day.localeCompare(a.day))[0];
  if (!newest || !newest.builders.length) return null;
  const age = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${newest.day}T00:00:00Z`)) / 864e5;
  return age >= 0 && age <= maxDays ? newest : null;
}

/** One villager across the games thanked that day: their changes added up, games listed by most changes. */
export function thankedPeople(builders: Thanked[]): (Credit & { id: string; changes: number; games: string[]; founding?: number; avatar?: string | null })[] {
  const by = new Map<string, Credit & { id: string; changes: number; games: { game: string; changes: number }[]; founding?: number; avatar?: string | null }>();
  for (const b of builders) {
    const p = by.get(b.id) ?? { id: b.id, name: b.name, ...(b.username ? { username: b.username } : {}), changes: 0, games: [], ...(b.founding ? { founding: b.founding } : {}), ...(b.avatar ? { avatar: b.avatar } : {}) };
    p.changes += b.changes;
    p.games.push({ game: b.game, changes: b.changes });
    by.set(b.id, p);
  }
  return [...by.values()]
    .sort((a, b) => b.changes - a.changes || a.name.localeCompare(b.name))
    .map((p) => ({ ...p, games: p.games.sort((a, b) => b.changes - a.changes).map((g) => g.game) }));
}

/** "Sunday, Dec 13" in plain words, without the browser's time zone moving the day. */
export const marketDayWords = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
