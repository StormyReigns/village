'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { avatarOf } from '@/lib/avatar';
import { isPostThread, listTopics, placeOf, type Place } from '@/lib/chat-data';
import { FIRST_TOPICS, pinnedFirst, RISING_DAYS, splitPost } from '@/lib/forum';
import { keep, recall } from '@/lib/chat-kept';
import { POST_ROOT, POST_WORDS, POSTS_MAX, WORDS_MAX } from '@/lib/early-chat';
import { warmPosts } from '@/app/g/[game]/workshop/useWorkshop';
import { asksForWords, topicKind, type TopicKind, type VoteCount } from '@/lib/forum-votes';
import { isSeed } from '@/lib/seed-lines';
import { nameRefs } from './linked';
import { readVotes } from './usePostVotes';
import { PINS_CHANGED, readPins } from './usePins';

// The posts a forum lists (docs/forums.md): each with its topic, how many replies and reactions it has, and when someone
// last spoke. An open post's own chat is the Workshop's chat code (useWorkshop's scope), not this.

export interface Person { id: string; name: string; username: string; avatarUrl?: string | null }
export interface Post {
  id: number; thread: string; place: Place; topic: { key: string; name: string; kind?: TopicKind } | null;
  title: string; rest: string; spoiler: boolean; author: Person;
  replies: number; reactions: number; at: string; lastAt: string; lastBy: string | null;
  /** Pinned to the top of its forum, and when. */
  pinned?: string;
  /** A Help post with a best answer. */
  answered?: boolean;
  /** An opinion post's votes, its split hidden until you've voted or enough people have. */
  votes?: VoteCount;
}
export interface TopicChoice { id: string | null; key: string; name: string }

type Row = Record<string, unknown>;
const person = (r: Row | null | undefined, id: string): Person => {
  const username = (r?.username as string) ?? 'villager';
  return { id, username, name: (r?.display_name as string) || username, avatarUrl: avatarOf(r) };
};

/** Whose posts: a place's, or the ones people have spoken in lately, in every game ('games') or every forum ('everywhere'). 'elsewhere': the
 *  ones people are answering in every game and the site forum, for under a quiet forum. */
export type From = Place | 'games' | 'everywhere' | 'elsewhere';
/** Reads them. Throws if it can't.
 *  `older`: with 'games', the newest posts whenever they were, not only the last days' (the home, when it's quiet).
 *  `first` has them a trip sooner, before their reactions are counted, when there's nothing else to wait for.
 *  `asPlayer`: a moderator seeing the site as someone else, so without the made-up villagers' words, which only staff are given. */
export async function loadPosts(from: From, first?: (posts: Post[]) => void, older = false, asPlayer = false): Promise<Post[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const wide = typeof from === 'string';
  const talk = (columns: string) => {
    const q = db.from('chat_messages').select(columns).is('removed_at', null);
    if (from === 'everywhere' || from === 'elsewhere') return q;
    return wide ? q.eq('scope', 'game') : from.scope === 'game' ? q.eq('scope', 'game').eq('game_id', from.game) : q.eq('scope', from.scope);
  };
  // The newest words said in any post, then the newest posts; a busy older post is fetched by its id.
  const recent = new Date(Date.now() - RISING_DAYS * 86400000).toISOString();
  let said = talk(POST_WORDS).like('thread_key', 'post:%');
  if (from === 'elsewhere') said = said.eq('scope', 'game');
  if (wide && !older) said = said.gte('created_at', recent);
  // The site's words whenever they were, so its replies are all counted, as in its own forum.
  const siteSaid = from === 'elsewhere' ? talk(POST_WORDS).like('thread_key', 'post:%').eq('scope', 'site').order('id', { ascending: false }).limit(WORDS_MAX) : null;
  const [words, newest, pins, site] = await Promise.all([
    said.order('id', { ascending: false }).limit(WORDS_MAX),
    wide && !older ? null : talk(POST_ROOT).not('topic_id', 'is', null).order('id', { ascending: false }).limit(POSTS_MAX),
    wide ? [] : readPins(from as Place).catch(() => []),
    siteSaid,
  ]);
  const wrong = words.error ?? newest?.error ?? site?.error;
  if (wrong) throw wrong;
  const given = (rows: unknown) => ((rows ?? []) as Row[]).filter((r) => !asPlayer || !isSeed(r.author_id as string));
  const lines = [...given(words.data), ...given(site?.data)];
  const roots = given(newest?.data);
  const have = new Set(roots.map((r) => `post:${r.id}`));
  const pinned = new Map(pins.map((p) => [p.id, p.at]));
  // However old, a pinned post is in the list.
  const wanted = from === 'elsewhere' ? lines.filter((w) => `post:${w.id}` !== w.thread_key && (w.created_at as string) >= recent).sort((a, b) => Number(b.id) - Number(a.id)) : lines;
  const missing = [...new Set([...pinned].map(([id]) => `post:${id}`).concat(wanted.map((w) => w.thread_key as string)))].filter((k) => isPostThread(k) && !have.has(k)).slice(0, 200);
  let split: Map<number, VoteCount> | null = null;
  const answered = new Set<number>(), reactions = new Map<number, number>(), late = missing.map((k) => Number(k.slice(5)));
  const replies = new Map<string, Row[]>();
  for (const w of lines) if (`post:${w.id}` !== w.thread_key) replies.set(w.thread_key as string, [...(replies.get(w.thread_key as string) ?? []), w]);
  const done = () => roots.flatMap((r): Post[] => {
    const place = placeOf(r.scope as string, (r.game_id as string) ?? null);
    if (!place) return [];
    const said = splitPost(r.body as string);
    const thread = `post:${r.id}`, answers = replies.get(thread) ?? [], last = answers[0];
    return [{
      id: r.id as number, thread, place, topic: (r.topic as Post['topic']) ?? null, ...said, spoiler: Boolean(r.spoiler),
      author: person(r.author as Row, r.author_id as string), replies: answers.length, reactions: reactions.get(r.id as number) ?? 0,
      at: r.created_at as string, lastAt: (last?.created_at ?? r.created_at) as string, lastBy: last ? person(last.author as Row, last.author_id as string).name : null,
      ...(pinned.has(r.id as number) ? { pinned: pinned.get(r.id as number) } : {}),
      ...(answered.has(r.id as number) ? { answered: true } : {}), ...(split?.has(r.id as number) && !asksForWords(said.title) ? { votes: split.get(r.id as number) } : {}),
    }];
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  if (!late.length) first?.(done());
  const ids = [...roots.map((r) => r.id as number), ...late];
  // Which are opinions is known for the ones listed; an older one spoken in again is asked about too.
  const opinions = [...roots.filter((r) => topicKind((r.topic as Row | null)?.kind) === 'opinion').map((r) => r.id as number), ...late];
  const [more, liked, best, votes] = await Promise.all([
    late.length ? talk(POST_ROOT).in('id', late) : null,
    ids.length ? db.from('chat_reactions').select('message_id').in('message_id', ids) : null,
    ids.length ? db.from('chat_answers').select('post_id').in('post_id', ids) : null,
    readVotes(opinions).catch(() => null),
  ]);
  if (more?.error) throw more.error;
  roots.push(...given(more?.data));
  for (const r of (liked?.data ?? []) as { message_id: number }[]) reactions.set(r.message_id, (reactions.get(r.message_id) ?? 0) + 1);
  for (const r of (best?.data ?? []) as { post_id: number }[]) answered.add(Number(r.post_id));
  split = votes;
  return done();
}

/** The posts at the top of a list have their chats read ahead, once the page is quiet. */
const AHEAD = 10;

/** A forum's posts, newest talk first, kept live. `line`: a name for its own live line, where the same list may be on the
 *  page twice (the forum home beside another list Next has kept): two can't share one. */
export function usePosts(from: From, line = '', older = false, asPlayer = false) {
  const scope = typeof from === 'string' ? from : from.scope, game = typeof from !== 'string' && from.scope === 'game' ? from.game : null;
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'offline'>('loading');
  const kept = `posts:${game ?? scope}${older ? ':older' : ''}${asPlayer ? ':player' : ''}`;
  /** The list on the page now: an answer to a read for another (before the page knew it's seen as someone else) is dropped. */
  const now = useRef(kept);
  const load = useCallback(async () => {
    try {
      const all = await loadPosts(scope === 'games' || scope === 'everywhere' || scope === 'elsewhere' ? scope : placeOf(scope, game)!, (p) => { if (now.current === kept) setPosts((had) => (had.length ? had : p)); }, older, asPlayer);
      if (now.current !== kept) return;
      setPosts(all); setState('ready');
      // Without the votes: a split you see because you voted isn't the next person's to see.
      keep(kept, pinnedFirst(all).slice(0, 60).map((p) => ({ ...p, votes: undefined })));
      // Then the # tags in their previews get their names.
      if (all.some((p) => !p.spoiler && p.rest.includes('<#'))) nameRefs(all.filter((p) => !p.spoiler).map((p) => p.rest)).then(() => setPosts((p) => [...p]));
      if (scope === 'elsewhere') return;
      const quiet = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 200));
      quiet(() => { warmPosts(all.slice(0, AHEAD)).catch(() => {}); });
    } catch { if (now.current === kept) setState((s) => (s === 'ready' ? s : 'offline')); }
  }, [scope, game, kept, older, asPlayer]);
  // As it was last seen, before the first frame is drawn.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reading what this device kept, after hydration
  useLayoutEffect(() => { const had = recall<Post[]>(kept); if (had) setPosts((p) => (p.length ? p : had)); }, [kept]);
  useEffect(() => {
    const db = browserClient();
    now.current = kept;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first read, then whatever the live line says
    load();
    if (!db) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    const filter = scope === 'everywhere' || scope === 'elsewhere' ? undefined : game ? `game_id=eq.${game}` : `scope=eq.${scope === 'games' ? 'game' : scope}`;
    const ch = db.channel(`forum:${game ?? scope}${line && `:${line}`}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', ...(filter && { filter }) }, ({ new: r }) => { if (isPostThread((r.thread_key as string) ?? null)) soon(); })
      .subscribe();
    window.addEventListener(PINS_CHANGED, load);
    return () => { clearTimeout(timer); window.removeEventListener(PINS_CHANGED, load); db.removeChannel(ch); };
  }, [load, kept, scope, game, line]);
  // What was read or kept before the page knew it's being seen as someone else.
  const shown = useMemo(() => (asPlayer ? posts.filter((p) => !isSeed(p.author.id)) : posts), [posts, asPlayer]);
  return { posts: shown, state, reload: load };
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
