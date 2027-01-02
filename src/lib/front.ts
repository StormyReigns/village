// What the front page's conversations need besides their titles (Build 90, docs/home.md, "What a post holds"): their messages, and for everyone
// signed out the whole answer, which the site asks for once a minute (src/lib/front-answer.ts, docs/database-use.md, "Signed out").
import type { SupabaseClient } from '@supabase/supabase-js';
import { THREAD_MAX } from './early-chat.ts';
import { FEED, FEED_PAGES, type FeedPart } from './home-feed.ts';
import type { Thing } from './things.ts';
import type { VideoDetails } from './videos.ts';

export type Row = Record<string, unknown>;
/** What entry_chats says of one (20270203000000_entry_chats.sql, Build 93): an entry's own chat that holds a poll or a picture, which is `id`. */
export interface EntryChat {
  id: number; card: string; game_id: string; name: string; page: string;
  /** The names its messages are kept under. */
  keys: string[];
  body: string; created_at: string; author: { id: string; username: string | null; display_name: string | null; avatar_url: string | null };
  replies: number; last_at: string; last_by: string | null;
}
/** A chat whose messages are read: its name, the message its card is about, and an entry's chat's `keys`. */
export interface Asked { thread: string; id: number; keys?: string[]; /** An entry's chat is only what was said in its own game. */ game?: string }
export const entryChatAsked = (c: EntryChat): Asked => ({ thread: `card:${c.card}`, id: c.id, keys: c.keys, game: c.game_id });

/** Every entry's chat the front page may show, before it picks. None while the database doesn't have the function yet. */
export async function readEntryChats(db: SupabaseClient): Promise<EntryChat[]> {
  const { data, error } = await db.rpc('entry_chats', {}, { get: true });
  if (error?.code === 'PGRST202') return [];
  if (error) throw error;
  return (data ?? []) as EntryChat[];
}

export interface Front {
  /** forum_list's answer, with only the posts a feed could show. */
  list: { posts: Row[]; topics: never[]; names: unknown[] };
  /** The entries' chats among them (Build 93); only with the first ones. */
  chats?: EntryChat[];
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
const threadOf = (r: Row) => r.thread_key as string;
/** The message a card is about: a post itself, or the poll or picture in an entry's chat (`root`, set by readFeed). */
export const isRoot = (r: Row) => r.root === true || threadOf(r) === `post:${r.id}`;

/** Names as a written-out filter takes them: a comma or a bracket in one is part of the name. */
const quoted = (keys: string[]) => keys.map((k) => `"${k.replace(/[\\"]/g, (c) => '\\' + c)}"`).join(',');

/** The newest messages of these chats, and the one each is about, however long ago it was. An entry's chat is given from that one on, all of it under the entry's name. */
export async function readFeed(db: SupabaseClient, chats: Asked[]): Promise<Row[]> {
  if (!chats.length) return [];
  const of = new Map(chats.flatMap((c) => (c.keys ?? [c.thread]).map((k) => [k, c] as const))), byRoot = new Map(chats.filter((c) => c.keys).map((c) => [c.id, c]));
  const ask = () => db.from('chat_messages').select(MESSAGE).is('removed_at', null).order('id', { ascending: false });
  // An entry's chat is asked for with its game and from its poll or picture on, so nothing else uses up the room there is.
  const posts = chats.filter((c) => !c.keys).map((c) => c.thread), entries = chats.filter((c) => c.keys?.length);
  const { data, error } = await (entries.length ? ask().or([...(posts.length ? [`thread_key.in.(${quoted(posts)})`] : []), ...entries.map((c) => `and(game_id.eq.${c.game},id.gte.${c.id},thread_key.in.(${quoted(c.keys!)}))`)].join(','))
    : ask().in('thread_key', posts)).limit(THREAD_MAX);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[], had = new Set(rows.map((r) => r.id as number));
  // A picture from before chats had names is under none of its chat's.
  const missing = chats.filter((c) => !had.has(c.id) && (c.keys || rows.length >= THREAD_MAX));
  if (missing.length) {
    const roots = await ask().in('id', missing.map((c) => c.id));
    if (roots.error) throw roots.error;
    rows.push(...(roots.data ?? []) as unknown as Row[]);
  }
  return rows.flatMap((r) => {
    const c = byRoot.get(r.id as number) ?? of.get(threadOf(r));
    if (!c?.keys) return [r];
    if (r.game_id !== c.game) return [];
    return (r.id as number) < c.id ? [] : [{ ...r, thread_key: c.thread, root: r.id === c.id }];
  });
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
