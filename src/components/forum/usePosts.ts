'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { asked, askedFront, signedOut } from '@/components/asked';
import { ranksReady } from '@/components/BuilderName';
import type { EntryChat } from '@/lib/front';
import { browserClient } from '@/lib/supabase/browser';
import { onWhose } from '@/lib/whose';
import { avatarOf } from '@/lib/avatar';
import { gamePlace, isPostThread, placeOf, type CameName, type Place } from '@/lib/chat-data';
import { FIRST_TOPICS, pinnedFirst, RISING_DAYS, splitPost } from '@/lib/forum';
import { catchUp, onReturn } from '@/lib/catch-up';
import { ASKED_S } from '@/lib/asked';
import { keep, recall } from '@/lib/chat-kept';
import { LIST } from '@/lib/early-chat';
import { warmPosts } from '@/app/g/[game]/workshop/useWorkshop';
import { asksForWords, toCount, topicKind, type TopicKind, type VoteCount } from '@/lib/forum-votes';
import { isSeed } from '@/lib/seed-lines';
import { learnNames, nameRefs } from './linked';
import { readVotes } from './usePostVotes';
import { PINS_CHANGED } from './usePins';

// The posts a forum lists (docs/forums.md): each with its topic, how many replies and reactions it has, and when someone
// last spoke. An open post's own chat is the Workshop's chat code (useWorkshop's scope), not this.

export interface Person { id: string; name: string; username: string; avatarUrl?: string | null }
export interface Post {
  id: number; thread: string; place: Place; topic: { key: string; name: string; kind?: TopicKind } | null;
  title: string; rest: string; spoiler: boolean; author: Person;
  replies: number; reactions: number; at: string; lastAt: string; lastBy: string | null;
  /** Pinned to the top of its forum, and when. */
  pinned?: string;
  /** One of the questions the forum started with. */
  starter?: boolean;
  /** A Help post with a best answer. */
  answered?: boolean;
  /** An opinion post's votes, its split hidden until you've voted or enough people have. */
  votes?: VoteCount;
  /** Not a post but an entry's own chat, on the front page for the poll or picture in it, which is `id` (Build 93). `title` is the entry's name. */
  entry?: { page: string; keys: string[] };
}
export interface TopicChoice { id: string | null; key: string; name: string }

type Who = { username?: string | null; display_name?: string | null; avatar_url?: string | null };
/** forum_list's answer (20270130000000_forum_list.sql). */
interface Answer {
  posts: {
    id: number; body: string; spoiler: boolean; created_at: string; scope: string; game_id: string | null; topic: Post['topic']; author: Who & { id: string };
    replies: number; last_at: string; last_by: string | null; reactions: number; pinned_at: string | null; starter: boolean; answered: boolean;
  }[];
  topics: TopicChoice[];
  names: CameName[];
}
const person = (r: Who & { id: string }): Person => {
  const username = r.username ?? 'villager';
  return { id: r.id, username, name: r.display_name || username, avatarUrl: avatarOf(r) };
};

/** The list's posts as the site draws them. */
function toPosts(rows: Answer['posts'], votes: Map<number, VoteCount> | null): Post[] {
  return rows.flatMap((r): Post[] => {
    const place = placeOf(r.scope, r.game_id);
    if (!place) return [];
    const said = splitPost(r.body), count = votes?.get(r.id);
    return [{
      id: r.id, thread: `post:${r.id}`, place, topic: r.topic, ...said, spoiler: r.spoiler, author: person(r.author), replies: r.replies, reactions: r.reactions,
      at: r.created_at, lastAt: r.last_at, lastBy: r.replies ? r.last_by ?? 'villager' : null,
      ...(r.pinned_at ? { pinned: r.pinned_at, starter: r.starter } : {}), ...(r.answered ? { answered: true } : {}),
      ...(count && !asksForWords(said.title) ? { votes: count } : {}),
    }];
  });
}
/** The posts in an answer that came from the site itself (src/lib/front-answer.ts). */
export function postsIn(list: unknown): Post[] { const { posts, names } = list as Answer; learnNames(names); return toPosts(posts, null); }

/** An entry's chat, as the front page's list has it among the posts. */
export const chatAsPost = (c: EntryChat): Post => ({
  id: c.id, thread: `card:${c.card}`, place: gamePlace(c.game_id), topic: null, title: c.name, rest: c.body, spoiler: false, author: person(c.author),
  replies: c.replies, reactions: 0, at: c.created_at, lastAt: c.last_at, lastBy: c.replies ? c.last_by ?? 'villager' : null, entry: { page: c.page, keys: c.keys },
});

/** Whose posts: a place's, or the ones people have spoken in lately, in every game ('games') or every forum ('everywhere'). 'elsewhere': the
 *  ones people are answering in every game and the site forum, for under a quiet forum. */
export type From = Place | 'games' | 'everywhere' | 'elsewhere';
export interface Listed { posts: Post[]; /** A forum's topics; none for a list of many forums. */ topics: TopicChoice[] }
/** Reads them, in one question, and then their votes, which are private and so counted on their own. Throws if it can't.
 *  `older`: with 'games', the newest posts whenever they were, not only the last days' (the home, when it's quiet).
 *  `first` has the list a trip sooner, before its votes.
 *  `asPlayer`: a moderator seeing the site as someone else, so without the made-up villagers' words, which only staff are given. */
export async function loadPosts(from: From, first?: (list: Listed) => void, older = false, asPlayer = false): Promise<Listed> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  // What the page's own HTML may have asked already (early-chat.ts): nothing that's as usual is said.
  const args = typeof from === 'string' ? { p_scope: from, ...(older ? {} : { p_days: RISING_DAYS }) } : { p_scope: from.scope, ...(from.scope === 'game' ? { p_game: from.game } : {}) };
  // Signed out on the forum home: the one answer everyone gets, its votes with it (src/lib/asked.ts). "Busy elsewhere" shows some of the same posts:
  // that answer has them all while fewer than 200 chats were spoken in, and past that lacks only those quiet longest.
  // And on the front page, where an opinion's votes aren't shown (src/lib/front-answer.ts).
  const ours = asPlayer || !signedOut() ? null : (from === 'everywhere' || from === 'elsewhere') && !older ? await asked('forums') : from === 'games' && older ? await askedFront().then((f) => f && { list: f.list as unknown, votes: [] }) : null;
  const { data, error } = ours ? { data: ours.list, error: null } : await db.rpc(LIST, { ...args, ...(asPlayer ? { p_player: true } : {}) }, { get: true });
  if (error) throw error;
  const { posts: rows, topics, names } = data as Answer;
  learnNames(names);
  const list = (votes: Map<number, VoteCount> | null): Listed => ({ topics, posts: toPosts(rows, votes) });
  if (ours) return list(new Map(ours.votes.map((r) => [Number(r.message_id), toCount(r)])));
  first?.(list(null));
  return list(await readVotes(rows.filter((r) => topicKind(r.topic?.kind) === 'opinion').map((r) => r.id)).catch(() => null));
}

/** The posts at the top of a list have their chats read ahead, once the page is quiet. */
const AHEAD = 10;

/** The longest a list's first draw waits for the titles beside its names, from when it's asked for: after it they'd push what's under them down a line. */
const TITLES_MS = 500;

/** A forum's posts, newest talk first, kept live. `line`: a name for its own live line, where the same list may be on the
 *  page twice (the forum home beside another list Next has kept): two can't share one. `away`: a chat is open in its place. */
export function usePosts(from: From, line = '', older = false, asPlayer = false, away = false) {
  const scope = typeof from === 'string' ? from : from.scope, game = typeof from !== 'string' && from.scope === 'game' ? from.game : null;
  const [posts, setPosts] = useState<Post[]>([]);
  /** A forum's topics: the ones it starts with at once, then the database's, which came with its posts. An id is needed to post in one. */
  const [topics, setTopics] = useState<TopicChoice[]>(() => (typeof from === 'string' ? [] : FIRST_TOPICS[from.scope].map((t) => ({ id: null, ...t }))));
  const [state, setState] = useState<'loading' | 'ready' | 'offline'>('loading');
  /** The front page's list. */
  const front = scope === 'games' && older;
  const kept = `posts:${game ?? scope}${older ? ':older' : ''}${asPlayer ? ':player' : ''}`;
  /** The list on the page now: an answer to a read for another (before the page knew it's seen as someone else) is dropped. */
  const now = useRef(kept);
  /** When the list on the page was last read: never, if it couldn't be. */
  const readAt = useRef({ of: '', at: 0 });
  const load = useCallback(async () => {
    try {
      const quiet = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 200));
      const titles = Promise.race([ranksReady(), new Promise((ok) => setTimeout(ok, TITLES_MS))]);
      const came = async (l: Listed) => {
        await titles;
        if (now.current !== kept) return;
        if (l.topics.length) setTopics(l.topics);
        setPosts((had) => (had.length ? had : l.posts));
        // Beside their votes, not after them. Signed out, a chat is read once it's pointed at or touched.
        if (scope !== 'elsewhere' && !(scope === 'game' && signedOut())) quiet(() => { warmPosts(l.posts.slice(0, AHEAD)).catch(() => {}); });
      };
      const { posts: all } = await loadPosts(scope === 'games' || scope === 'everywhere' || scope === 'elsewhere' ? scope : placeOf(scope, game)!, came, older, asPlayer);
      await titles;
      if (now.current !== kept) return;
      setPosts(all); setState('ready'); readAt.current = { of: kept, at: Date.now() };
      // Without the votes: a split you see because you voted isn't the next person's to see.
      keep(kept, pinnedFirst(all).slice(0, 60).map((p) => ({ ...p, votes: undefined })));
      // Then the # tags in their previews get their names.
      if (!(front && signedOut()) && all.some((p) => !p.spoiler && p.rest.includes('<#'))) nameRefs(all.filter((p) => !p.spoiler).map((p) => p.rest)).then(() => setPosts((p) => [...p]));
    } catch { if (now.current === kept) { readAt.current = { of: kept, at: 0 }; setState((s) => (s === 'ready' ? s : 'offline')); } }
  }, [scope, game, kept, older, asPlayer, front]);
  /** Signed out, the forum home, the front page and a game's forum are only read: no live line, and no chats fetched before one is pointed at. It's read again on
   *  coming back to the tab, or to the list from a chat, and if they sign in. */
  const reading = scope === 'everywhere' || scope === 'elsewhere' || scope === 'game' || front, [whoseTurn, setTurn] = useState(0);
  useEffect(() => {
    if (!reading) return;
    // A new device learning who's signed in hasn't signed in: a game's forum isn't read twice for it.
    let out = signedOut();
    return onWhose(() => { const was = out; out = signedOut(); if (was !== out || (scope !== 'game' && scope !== 'elsewhere')) setTurn((n) => n + 1); });
  }, [reading, scope]);
  // As it was last seen, before the first frame is drawn.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reading what this device kept, after hydration
  useLayoutEffect(() => { const had = recall<Post[]>(kept); if (had) setPosts((p) => (p.length ? p : had)); }, [kept]);
  useEffect(() => {
    const db = browserClient();
    now.current = kept;
    load();
    if (!db) return;
    if (reading && signedOut()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    const filter = scope === 'everywhere' || scope === 'elsewhere' ? undefined : game ? `game_id=eq.${game}` : `scope=eq.${scope === 'games' ? 'game' : scope}`;
    const back = catchUp(load);
    const ch = db.channel(`forum:${game ?? scope}${line && `:${line}`}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', ...(filter && { filter }) }, ({ new: r }) => { if (isPostThread((r.thread_key as string) ?? null)) soon(); })
      .subscribe(back.heard);
    window.addEventListener(PINS_CHANGED, load);
    return () => { clearTimeout(timer); back.stop(); window.removeEventListener(PINS_CHANGED, load); db.removeChannel(ch); };
  }, [load, kept, scope, game, line, reading, whoseTurn]);
  useEffect(() => {
    if (!reading || away || !signedOut()) return;
    // A game's list is asked of the database itself: once a minute at most, as often as the forum home's kept answer changes.
    return onReturn(() => readAt.current.of === kept && Date.now() - readAt.current.at > (game || scope === 'elsewhere' ? ASKED_S * 1000 : 0), load);
  }, [reading, away, load, kept, game, scope, whoseTurn]);
  // What was read or kept before the page knew it's being seen as someone else.
  const shown = useMemo(() => (asPlayer ? posts.filter((p) => !isSeed(p.author.id)) : posts), [posts, asPlayer]);
  return { posts: shown, topics, state, reload: load };
}
