'use client';

import { useCallback, useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { avatarOf } from '@/lib/avatar';
import { isPostThread, listTopics, placeOf, type Place } from '@/lib/chat-data';
import { FIRST_TOPICS, RISING_DAYS, splitPost } from '@/lib/forum';

// The posts a forum lists (docs/forums.md): each with its topic, how many replies and reactions it has, and when someone
// last spoke. An open post's own chat is the Workshop's chat code (useWorkshop's scope), not this.

export interface Person { id: string; name: string; username: string; avatarUrl?: string | null }
export interface Post {
  id: number; thread: string; place: Place; topic: { key: string; name: string } | null;
  title: string; rest: string; spoiler: boolean; author: Person;
  replies: number; reactions: number; at: string; lastAt: string; lastBy: string | null;
}
export interface TopicChoice { id: string | null; key: string; name: string }

type Row = Record<string, unknown>;
const ROOT = 'id, body, spoiler, created_at, author_id, scope, game_id, topic:chat_topics(key, name), author:profiles!chat_messages_author_id_fkey(*)';
const person = (r: Row | null | undefined, id: string): Person => {
  const username = (r?.username as string) ?? 'villager';
  return { id, username, name: (r?.display_name as string) || username, avatarUrl: avatarOf(r) };
};

/** Reads a place's posts, or with 'games' the ones people have spoken in lately in every game. Throws if it can't. */
export async function loadPosts(from: Place | 'games'): Promise<Post[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const talk = (columns: string) => {
    const q = db.from('chat_messages').select(columns).is('removed_at', null).eq('scope', from === 'games' ? 'game' : from.scope);
    return from !== 'games' && from.scope === 'game' ? q.eq('game_id', from.game) : q;
  };
  // The newest words said in any post, then the newest posts; a busy older post is fetched by its id.
  let said = talk('id, thread_key, created_at, author_id, author:profiles!chat_messages_author_id_fkey(username, display_name)').like('thread_key', 'post:%');
  if (from === 'games') said = said.gte('created_at', new Date(Date.now() - RISING_DAYS * 86400000).toISOString());
  const [words, newest] = await Promise.all([
    said.order('id', { ascending: false }).limit(1000),
    from === 'games' ? null : talk(ROOT).not('topic_id', 'is', null).order('id', { ascending: false }).limit(200),
  ]);
  if (words.error || newest?.error) throw words.error ?? newest!.error;
  const lines = (words.data ?? []) as unknown as Row[];
  const roots = [...((newest?.data ?? []) as unknown as Row[])];
  const have = new Set(roots.map((r) => `post:${r.id}`));
  const missing = [...new Set(lines.map((w) => w.thread_key as string))].filter((k) => isPostThread(k) && !have.has(k)).slice(0, 200);
  if (missing.length) {
    const more = await talk(ROOT).in('id', missing.map((k) => Number(k.slice(5))));
    if (more.error) throw more.error;
    roots.push(...((more.data ?? []) as unknown as Row[]));
  }
  const reactions = new Map<number, number>();
  if (roots.length) {
    const { data } = await db.from('chat_reactions').select('message_id').in('message_id', roots.map((r) => r.id as number));
    for (const r of (data ?? []) as { message_id: number }[]) reactions.set(r.message_id, (reactions.get(r.message_id) ?? 0) + 1);
  }
  const replies = new Map<string, Row[]>();
  for (const w of lines) if (`post:${w.id}` !== w.thread_key) replies.set(w.thread_key as string, [...(replies.get(w.thread_key as string) ?? []), w]);
  return roots.flatMap((r): Post[] => {
    const place = placeOf(r.scope as string, (r.game_id as string) ?? null);
    if (!place) return [];
    const thread = `post:${r.id}`, answers = replies.get(thread) ?? [], last = answers[0];
    return [{
      id: r.id as number, thread, place, topic: (r.topic as Post['topic']) ?? null, ...splitPost(r.body as string), spoiler: Boolean(r.spoiler),
      author: person(r.author as Row, r.author_id as string), replies: answers.length, reactions: reactions.get(r.id as number) ?? 0,
      at: r.created_at as string, lastAt: (last?.created_at ?? r.created_at) as string, lastBy: last ? person(last.author as Row, last.author_id as string).name : null,
    }];
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** A forum's posts, newest talk first, kept live. */
export function usePosts(from: Place | 'games') {
  const scope = from === 'games' ? 'games' : from.scope, game = from !== 'games' && from.scope === 'game' ? from.game : null;
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'offline'>('loading');
  const load = useCallback(async () => {
    try { setPosts(await loadPosts(scope === 'games' ? 'games' : placeOf(scope, game)!)); setState('ready'); } catch { setState((s) => (s === 'ready' ? s : 'offline')); }
  }, [scope, game]);
  useEffect(() => {
    const db = browserClient();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first read, then whatever the live line says
    load();
    if (!db) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    const filter = game ? `game_id=eq.${game}` : `scope=eq.${scope === 'games' ? 'game' : scope}`;
    const ch = db.channel(`forum:${game ?? scope}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter }, ({ new: r }) => { if (isPostThread((r.thread_key as string) ?? null)) soon(); })
      .subscribe();
    return () => { clearTimeout(timer); db.removeChannel(ch); };
  }, [load, scope, game]);
  return { posts, state, reload: load };
}

/** A forum's topics: the ones it starts with at once, then the database's list. An id is needed to post in one. */
export function useTopics(place: Place): TopicChoice[] {
  const scope = place.scope, game = place.scope === 'game' ? place.game : null;
  const [topics, setTopics] = useState<TopicChoice[]>(() => FIRST_TOPICS[scope].map((t) => ({ id: null, ...t })));
  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    let gone = false;
    listTopics(db, placeOf(scope, game)!).then((r) => { if (!gone && r.ok && r.data.length) setTopics(r.data.map(({ id, key, name }) => ({ id, key, name }))); }, () => {});
    return () => { gone = true; };
  }, [scope, game]);
  return topics;
}
