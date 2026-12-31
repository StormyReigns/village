import 'server-only';
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Tint } from '@/data/pages';
import { getApp } from './app-data';
import { findGame } from './games-data';
import { isPostThread, type Place } from './chat-data';
import { forumHref, forumName, MAIN_CHAT, splitPost } from './forum';
import { chatWords } from './chat-words';
import { refKeyName } from './chat-names';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

// What a pasted link to a chat, or to one message in it, says (docs/forums.md, "What a pasted link says"; Build 74): the chat's title, its
// forum, and a first line. Read as a visitor who isn't signed in, so a removed message, staff's made-up content and anything else the
// database keeps from strangers is never in a preview; and a message marked as a spoiler says only that.

interface Said { id: number; scope: string; game: string | null; thread: string | null; body: string; spoiler: boolean; topic: string | null }
interface Row { id: number; scope: string; game_id: string | null; thread_key: string | null; body: string; spoiler: boolean; topic: { name: string } | null }
const COLUMNS = 'id, scope, game_id, thread_key, body, spoiler, topic:chat_topics(name)';

/** One message by its number, or a thread's first. One small question for everyone, kept 5 minutes (docs/database-use.md). */
async function read(by: { id: number } | { game: string; thread: string }): Promise<Said | null> {
  'use cache: remote';
  if (!supabaseConfigured) { cacheLife('hours'); return null; }
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const q = db.from('chat_messages').select(COLUMNS).eq('kind', 'chat').is('removed_at', null);
  const { data, error } = await ('id' in by ? q.eq('id', by.id) : q.eq('scope', 'game').eq('game_id', by.game).eq('thread_key', by.thread)).order('id').limit(1);
  if (error) { console.warn(`[chat preview] ${error.message}`); cacheLife('minutes'); return null; }
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const r = (data as unknown as Row[])[0];
  return r ? { id: r.id, scope: r.scope, game: r.game_id, thread: r.thread_key, body: r.body, spoiler: r.spoiler, topic: r.topic?.name ?? null } : null;
}

export interface ChatPreview {
  title: string; line: string;
  /** "Ocarina of Time › Help": where it is. */
  where: string;
  tint: Tint;
  /** The chat's own address. */
  at: string;
  /** What its picture is made from: a post's number, or the message the link names. */
  message: number | null;
}

const SPOILER = 'Spoilers inside. Open it to read.';
const asNumber = (s: string | null | undefined) => (s && /^\d{1,15}$/.test(s) ? Number(s) : null);

/** A chat's preview, or null where there's none to give (the forum's own is used): no such chat, removed, or in another forum. */
export async function chatPreview(place: Place, chat: string | null | undefined, msg: string | null | undefined): Promise<ChatPreview | null> {
  const game = place.scope === 'game' ? await findGame(place.game) : undefined;
  if (place.scope === 'game' && !game) return null;
  const here = (m: Said | null) => (m && m.scope === place.scope && m.game === (game?.id ?? null) ? m : null);
  const named = here(asNumber(msg) ? await read({ id: asNumber(msg)! }) : null);
  // A message's own link goes to whatever chat it's in.
  const key = chat || (named ? named.thread ?? MAIN_CHAT : null);
  if (!key) return null;
  const forum = forumName(place, game?.shortTitle), tint: Tint = game?.hue ?? (place.scope === 'talk' ? 'teal' : 'leaf');
  const names = game ? refKeyName(await getApp(game.id)) : () => null;
  const say = (m: Said, text: string) => (m.spoiler ? SPOILER : chatWords(text, names));
  const inIt = named && (named.thread ?? MAIN_CHAT) === key ? named : null;
  const at = forumHref(place, { chat: key });

  const post = isPostThread(key) ? Number(key.slice(5)) : null;
  if (post) {
    const root = here(await read({ id: post }));
    if (!root) return null;
    const { title, rest } = splitPost(root.body);
    const said = inIt && inIt.id !== root.id ? say(inIt, inIt.body) : say(root, rest);
    return { title: chatWords(title, names, 100) || 'A chat', line: said || `A chat in ${forum}.`, where: [forum, root.topic].filter(Boolean).join(' › '), tint, at, message: inIt?.id ?? root.id };
  }
  if (!game) return null;
  // A Workshop chat: about an entry, a Block, an update, or the main one.
  const about = key === MAIN_CHAT ? 'Workshop chat' : key.startsWith('draft:') ? 'An update in the Workshop' : names({ game: game.id, key });
  if (!about) return null;
  const first = inIt ?? (key === MAIN_CHAT ? null : here(await read({ game: game.id, thread: key })));
  return {
    title: about, line: (first && say(first, first.body)) || (key === MAIN_CHAT ? `Where the builders of the ${game.shortTitle} app talk it over.` : `What players say about it in the ${game.shortTitle} Workshop.`),
    where: `${forum} › Workshop`, tint, at, message: first?.id ?? null,
  };
}

/** Its picture: by the message it's made from, so nothing in the address can put words on a card. */
export const chatPreviewOf = async (message: number): Promise<ChatPreview | null> => {
  const m = await read({ id: message });
  if (!m) return null;
  const place: Place | null = m.scope === 'game' ? (m.game ? { scope: 'game', game: m.game } : null) : m.scope === 'site' || m.scope === 'talk' ? { scope: m.scope } : null;
  return place && chatPreview(place, null, String(message));
};
