// What the front page's conversations need besides their titles (Build 90, docs/home.md, "What a post holds"): their messages, and for everyone
// signed out the whole answer, which the site asks for once a minute (src/lib/front-answer.ts, docs/database-use.md, "Signed out").
import type { SupabaseClient } from '@supabase/supabase-js';
import { THREAD_MAX } from './early-chat.ts';
import { FEED, FEED_PAGES, type FeedPart } from './home-feed.ts';
import type { Thing } from './things.ts';
import type { VideoDetails } from './videos.ts';

export type Row = Record<string, unknown>;
export interface Front {
  /** forum_list's answer, with only the posts a feed could show. */
  list: { posts: Row[]; topics: never[]; names: unknown[] };
  /** Their messages, newest first: the post, the latest replies, and who spoke in the last day. */
  rows: Row[];
  /** What the posts and replies point at, by refKey (null: gone), and the videos placed in the posts (null: can't be shown). */
  things: Record<string, Thing | null>; videos: Record<string, VideoDetails | null>;
  /** How many messages the chats about fresh builds have, by chat. */
  talk: Record<string, number>;
  /** Whether anything comes after these: if not, nobody need ask. */
  more: boolean;
}

/** Where the front page's conversations are asked for: the first ones, or a part of what comes after (Build 92). */
export const frontPath = (part?: FeedPart) => `/api/asked/front${part ? `?${new URLSearchParams([...(part.game ? [['game', part.game]] : []), ['page', String(part.page)]])}` : ''}`;
/** What such an address asks for (undefined: the first ones), or null unless it's written exactly as frontPath writes it: any other would be one more
 *  answer to keep. `search`: with its "?". */
export function frontPart(search: string): FeedPart | undefined | null {
  if (!search) return undefined;
  const q = new URLSearchParams(search), game = q.get('game') ?? undefined, page = Number(q.get('page'));
  return Number.isInteger(page) && page >= 1 && page <= FEED_PAGES && frontPath({ game, page }).endsWith(search) ? { game, page } : null;
}

/** A poll's votes come with its message, as the chats read ahead have them (WITH_EXTRAS in useWorkshop.ts). */
const MESSAGE = 'id,body,spoiler,kind,thread_key,scope,game_id,attachments,poll,created_at,author_id,author:profiles!chat_messages_author_id_fkey(*),'
  + 'votes:chat_poll_votes(message_id,choice,profile_id,voted_at,profile:profiles!chat_poll_votes_profile_id_fkey(*))';
const threadOf = (r: Row) => r.thread_key as string, isRoot = (r: Row) => threadOf(r) === `post:${r.id}`;

/** The newest messages of these posts, and each post itself, however long ago it was. */
export async function readFeed(db: SupabaseClient, threads: string[]): Promise<Row[]> {
  if (!threads.length) return [];
  const ask = () => db.from('chat_messages').select(MESSAGE).is('removed_at', null).order('id', { ascending: false });
  const { data, error } = await ask().in('thread_key', threads).limit(THREAD_MAX);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[], had = new Set(rows.filter(isRoot).map(threadOf)), missing = rows.length < THREAD_MAX ? [] : threads.filter((t) => !had.has(t));
  if (!missing.length) return rows;
  const roots = await ask().in('id', missing.map((t) => Number(t.slice(5))));
  if (roots.error) throw roots.error;
  return [...rows, ...(roots.data ?? []) as unknown as Row[]];
}

const who = (p: unknown) => { const a = p as Row | null; return a && { username: a.username, display_name: a.display_name, avatar_url: a.avatar_url, ...(a.picture === undefined ? {} : { picture: a.picture }) }; };
/** Only what a feed draws: of each chat its post, the latest few replies and one message from each person who spoke lately; of a person their name and picture. */
export function trimFeed(rows: Row[], now = Date.now()): Row[] {
  const shown = new Map<string, number>(), spoke = new Set<string>();
  return rows.filter((r) => {
    if (r.kind === 'system') return false;
    const t = threadOf(r), person = `${t} ${r.author_id}`, lately = now - new Date(r.created_at as string).getTime() < FEED.talkingMs, fresh = lately && !spoke.has(person);
    if (lately) spoke.add(person);
    if (isRoot(r)) return true;
    // A spoiler isn't shown, so it doesn't use up a place.
    const n = shown.get(t) ?? 0, words = !r.spoiler && n < FEED.lead;
    if (words) shown.set(t, n + 1);
    return words || fresh;
  }).map((r) => ({ ...r, ...(r.spoiler ? { body: '', attachments: [], poll: null } : {}), author: who(r.author), votes: r.spoiler ? [] : ((r.votes ?? []) as Row[]).map((v) => ({ ...v, profile: who(v.profile) })) }));
}
