// The data under the forums (Build 25; 20261222000000_chat_data.sql, audit/2026-12-22-chat-report.md): topics, follows,
// read marks, your unread counts, your chats, and posting outside a game. Data helpers only: no screen uses them yet.
//
// Every helper takes the Supabase client (browserClient() in the app), so the tests can hand in a stand-in, and returns
// a typed result: { ok: true, data } or { ok: false, error } with the error in plain words. Supabase errors are always
// checked, never thrown past here.
//
// What the database does on its own, so nothing here needs to: posting the first message of a thread makes its author
// follow it ('auto', only threads you start), and any post moves your own read mark to it. Tagging someone (<@id>) or
// replying to their message adds a mention for them.

import type { SupabaseClient } from '@supabase/supabase-js';

/** Just the parts of the Supabase client these use. */
export type ChatDb = Pick<SupabaseClient, 'from' | 'rpc'>;

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Where a chat lives: a game (its Workshop chat and its forum), the site forum, or Village talk. */
export type Place = { scope: 'game'; game: string } | { scope: 'site' } | { scope: 'talk' };

/** One chat: a thread in a place, or (thread null) the place's main chat. Thread keys are src/lib/threads.ts's, plus
 *  post:<id> for a forum post. */
export interface ChatRef { place: Place; thread: string | null }

export interface Topic { id: string; place: Place; everyGame: boolean; key: string; name: string; position: number }

export type Follow = 'self' | 'auto' | 'off' | null;

export interface MyChat {
  ref: ChatRef;
  follow: Follow;
  /** Following it, by choice or because you started it. */
  following: boolean;
  posted: boolean;
  /** The last message you read: where to bring you back. */
  lastReadId: number;
  unread: number;
  lastId: number | null;
  lastAt: string | null;
}

export interface ChatCounts { threads: number; mentions: number; total: number }

export const SITE: Place = { scope: 'site' };
export const TALK: Place = { scope: 'talk' };
export const gamePlace = (game: string): Place => ({ scope: 'game', game });

/** A place as the database's arguments. */
export const placeArgs = (p: Place) => ({ p_scope: p.scope, p_game: p.scope === 'game' ? p.game : null });

/** A place from a row's scope and game_id; null for anything the database shouldn't hold. */
export function placeOf(scope: string, game: string | null): Place | null {
  if (scope === 'game') return game ? { scope, game } : null;
  if (scope === 'site' || scope === 'talk') return game ? null : { scope };
  return null;
}

/** A forum post's thread key, from its first message's id. */
export const postThread = (id: number) => `post:${id}`;
export const isPostThread = (key: string | null): key is string => !!key && /^post:\d+$/.test(key);

/** A topic's key from its name, the way the database accepts it: "Show and tell" → "show-and-tell". */
export function topicKey(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
}
export const canNameTopic = (name: string) => name.trim().length >= 2 && name.trim().length <= 40 && topicKey(name).length >= 2;

/** Database errors in words a villager can act on. */
export function chatError(message: string): string {
  if (/slow down/i.test(message)) return message.replace(/^.*?(Slow down)/i, '$1');
  if (/sign in first|permission denied|row-level security|JWT/i.test(message)) return 'Sign in first.';
  if (/fetch|network/i.test(message)) return "Couldn't reach the village. Check your connection and try again.";
  if (/chat_messages_scope_check|chat_topics_scope|chat_thread_marks_place/.test(message)) return "That place isn't here.";
  if (/chat_topics_key|chat_topics_name/.test(message)) return 'Give the topic a name of 2 to 40 letters.';
  if (/chat_topics_unique/.test(message)) return 'That topic is already here.';
  return message;
}

const fail = (error: { message: string }): { ok: false; error: string } => ({ ok: false, error: chatError(error.message) });
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0));

// Topics -----------------------------------------------------------------------------------------------------------

/** A place's topics, in their order: for a game, every game's topics and its own. */
export async function listTopics(db: ChatDb, place: Place): Promise<Result<Topic[]>> {
  let q = db.from('chat_topics').select('id, scope, game_id, key, name, position').eq('scope', place.scope);
  q = place.scope === 'game' ? q.or(`game_id.is.null,game_id.eq.${place.game}`) : q.is('game_id', null);
  const { data, error } = await q.order('position').order('name');
  if (error) return fail(error);
  const topics: Topic[] = [];
  for (const r of (data ?? []) as { id: string; scope: string; game_id: string | null; key: string; name: string; position: number }[]) {
    // A topic for every game belongs to this game too.
    const at = placeOf(r.scope, r.game_id) ?? (r.scope === 'game' && place.scope === 'game' ? place : null);
    if (at) topics.push({ id: r.id, place: at, everyGame: r.scope === 'game' && r.game_id === null, key: r.key, name: r.name, position: r.position });
  }
  return { ok: true, data: topics };
}

/** A moderator adds a topic to a place (with everyGame, to every game: Village moderators only). The new topic's id. */
export async function addTopic(db: ChatDb, place: Place, name: string, opts: { everyGame?: boolean } = {}): Promise<Result<string>> {
  if (!canNameTopic(name)) return { ok: false, error: 'Give the topic a name of 2 to 40 letters.' };
  const { p_scope, p_game } = placeArgs(place);
  const { data, error } = await db.rpc('add_chat_topic', {
    p_scope, p_game: opts.everyGame ? null : p_game, p_key: topicKey(name), p_name: name.trim(),
  });
  if (error) return fail(error);
  return typeof data === 'string' ? { ok: true, data } : { ok: false, error: 'The topic was not added.' };
}

// Follows and read marks -------------------------------------------------------------------------------------------

/** Follow a chat, or stop following it (it then stays unfollowed, even if you post there again). */
export async function followChat(db: ChatDb, ref: ChatRef, on: boolean): Promise<Result<null>> {
  const { error } = await db.rpc('follow_chat_thread', { ...placeArgs(ref.place), p_thread: ref.thread, p_follow: on });
  return error ? fail(error) : { ok: true, data: null };
}

/** You've read a chat up to this message. A mark never moves back, and stops at the newest message. Mentions up to it
 *  are read too. */
export async function markChatRead(db: ChatDb, ref: ChatRef, upto: number): Promise<Result<null>> {
  if (!Number.isFinite(upto) || upto < 0) return { ok: false, error: 'Say which message was read.' };
  const { error } = await db.rpc('mark_chat_read', { ...placeArgs(ref.place), p_thread: ref.thread, p_upto: Math.floor(upto) });
  return error ? fail(error) : { ok: true, data: null };
}

/** Your mentions read: all of them, or up to a message. How many were marked. */
export async function markMentionsRead(db: ChatDb, upto?: number): Promise<Result<number>> {
  const { data, error } = await db.rpc('mark_chat_mentions_read', { p_upto: upto ?? null });
  return error ? fail(error) : { ok: true, data: num(data) };
}

/** The header badge: unread messages in chats you follow, unread mentions, and both counted once. */
export async function myChatCounts(db: ChatDb): Promise<Result<ChatCounts>> {
  const { data, error } = await db.rpc('my_chat_counts');
  if (error) return fail(error);
  const r = (Array.isArray(data) ? data[0] : data) as { threads?: unknown; mentions?: unknown; total?: unknown } | null;
  return { ok: true, data: { threads: num(r?.threads), mentions: num(r?.mentions), total: num(r?.total) } };
}

interface ChatRow {
  scope: string; game_id: string | null; thread_key: string | null; follow: string | null; posted: boolean;
  last_read_id: number | string; unread: number | string | null; last_id: number | string | null; last_at: string | null;
}

/** A my_chats row as the app reads it; null for a row it can't place. */
export function toMyChat(r: ChatRow): MyChat | null {
  const place = placeOf(r.scope, r.game_id);
  if (!place) return null;
  const follow: Follow = r.follow === 'self' || r.follow === 'auto' || r.follow === 'off' ? r.follow : null;
  return {
    ref: { place, thread: r.thread_key }, follow, following: follow === 'self' || follow === 'auto', posted: !!r.posted,
    lastReadId: num(r.last_read_id), unread: num(r.unread), lastId: r.last_id == null ? null : num(r.last_id), lastAt: r.last_at,
  };
}

/** Your chats: the ones you follow or posted in (not ones you unfollowed), newest first, with unread counts. */
export async function myChats(db: ChatDb, max = 50): Promise<Result<MyChat[]>> {
  const { data, error } = await db.rpc('my_chats', { max_rows: max });
  if (error) return fail(error);
  return { ok: true, data: ((data ?? []) as ChatRow[]).map(toMyChat).filter((c): c is MyChat => c !== null) };
}

// Posting outside the Workshop ---------------------------------------------------------------------------------------

export interface NewChatMessage {
  place: Place;
  authorId: string;
  body: string;
  /** A new forum post in this topic: it starts its own thread (post:<its id>). */
  topicId?: string;
  /** A reply in a thread (for a post's replies, its post:<id>). Not with topicId. */
  thread?: string | null;
  replyTo?: number | null;
  spoiler?: boolean;
  /** Pictures already uploaded, and a poll asking the body's words. Only sent when there are any. */
  attachments?: { path: string; w: number; h: number }[];
  poll?: unknown;
}

/** Posts a message in any place: the site forum, Village talk, or a game. Its id and thread. */
export async function postChatMessage(db: ChatDb, m: NewChatMessage): Promise<Result<{ id: number; threadKey: string | null }>> {
  const body = m.body.trim();
  if (!body) return { ok: false, error: 'Write something first.' };
  if (body.length > 4000) return { ok: false, error: '4000 characters at most.' };
  if (m.topicId && m.thread) return { ok: false, error: 'A post starts its own thread.' };
  const { p_scope, p_game } = placeArgs(m.place);
  const { data, error } = await db.from('chat_messages').insert({
    scope: p_scope, game_id: p_game, author_id: m.authorId, body,
    topic_id: m.topicId ?? null, thread_key: m.thread ?? null, reply_to: m.replyTo ?? null, spoiler: !!m.spoiler,
    ...(m.attachments?.length ? { attachments: m.attachments } : {}), ...(m.poll ? { poll: m.poll } : {}),
  }).select('id, thread_key').single();
  if (error) return fail(error);
  const row = data as { id: number | string; thread_key: string | null } | null;
  return row ? { ok: true, data: { id: num(row.id), threadKey: row.thread_key } } : { ok: false, error: 'The message was not sent.' };
}
