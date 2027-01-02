'use client';

import { useEffect, useRef, useState } from 'react';
import { toAuthor, toMessage, type ChatMessage } from '@/app/g/[game]/workshop/useWorkshop';
import { knowVideo } from '@/app/g/[game]/workshop/chat/video-details';
import { askedFront, signedOut } from '@/components/asked';
import { browserClient } from '@/lib/supabase/browser';
import { entryChatAsked, isRoot, readFeed, type Asked, type Front, type Row } from '@/lib/front';
import { FEED, talking } from '@/lib/home-feed';
import { ownHosts } from '@/lib/links';
import type { PollVote } from '@/lib/polls';
import { chatHolds, holdsOf, restOf, sayVideos, type Hold } from '@/lib/post-holds';
import { isSeed } from '@/lib/seed-lines';
import { refKey, type Thing } from '@/lib/things';
import { readDetails } from '@/lib/video-details';
import { firstLine, learnThings, nameRefs } from '@/components/forum/linked';
import type { Person, Post } from '@/components/forum/usePosts';

// What the home's posts show besides their title (Builds 37, 45 and 90, docs/home.md): what the post holds, the latest things said in it,
// and who's talking. Signed out all of it is in the one answer everyone gets (src/lib/front-answer.ts).

export interface Said { id: number; author: Person; line: string; createdAt: string }
export interface Inside {
  /** The post itself, as the chat has it. */
  post: ChatMessage | null;
  /** What it holds that's drawn here, and what the rest of it is called, if there's more. */
  hold: Hold | undefined; rest: string | null;
  /** Its poll's votes, in the order they came. */
  votes: PollVote[];
  /** What its card points at, when that came along (null: gone). Undefined: the card asks for itself. */
  thing: Thing | null | undefined;
  /** An entry's chat: the entry, when it came along. Undefined: its card asks for it. */
  entry?: Thing | null;
  /** The latest replies, oldest first. */
  said: Said[];
  /** Who has spoken in the last day, the latest first, when it's more than one person. */
  people: Person[];
}

const pictures = (r: Row) => (r.attachments as unknown[] | null)?.length ?? 0;
const holdsIn = (r: Row) => { const all = r.spoiler ? [] : holdsOf({ body: r.body as string, pictures: pictures(r), poll: Boolean(r.poll) }, ownHosts()); return r.root ? chatHolds(all) : all; };
/** What's asked of a card's chat. */
export const askedOf = (p: Post): Asked => ({ thread: p.thread, id: p.id, ...(p.entry && { keys: p.entry.keys, ...(p.place.scope === 'game' && { game: p.place.game }) }) });

/** What the site's own answers said, signed out: each chat's messages as last heard, and what the posts point at. A chat that isn't in the newest
 *  answer (it asks for the first posts only) keeps what it had. */
const heard = { rows: new Map<string, Row[]>(), things: {} as Front['things'] };
export function learnFront(came: Front) {
  for (const t of [...came.list.posts.map((p) => `post:${p.id}`), ...(came.chats ?? []).map((c) => entryChatAsked(c).thread)]) heard.rows.set(t, []);
  for (const r of came.rows) heard.rows.get(r.thread_key as string)?.push(r);
  Object.assign(heard.things, came.things);
  learnThings(came.things);
  for (const [id, v] of Object.entries(came.videos)) knowVideo(id, v);
}

export async function readInside(chats: Asked[], asPlayer: boolean): Promise<Map<string, Inside>> {
  const ours = asPlayer ? undefined : await askedFront();
  if (ours) { learnFront(ours); return insideOf(chats, chats.flatMap((c) => heard.rows.get(c.thread) ?? []), asPlayer, heard.things); }
  const db = browserClient();
  if (!db) throw new Error('offline');
  const rows = (await readFeed(db, chats)).filter((r) => r.kind !== 'system' && !(asPlayer && isSeed(r.author_id as string)));
  // Known before anything is drawn: a video that can't be shown is a line, not a frame that goes away.
  const videos = rows.flatMap((r) => { const [h] = isRoot(r) ? holdsIn(r) : []; return h?.kind === 'video' && !h.url ? [h.video.id] : []; });
  await Promise.all([
    nameRefs(rows.filter((r) => !r.spoiler).map((r) => r.body as string)).catch(() => {}),
    videos.length ? readDetails(db, videos).then(({ by, error }) => { if (!error) for (const id of videos) { const v = by.get(id); knowVideo(id, v?.ok ? v : null); } }).catch(() => {}) : null,
  ]);
  return insideOf(chats, rows, asPlayer);
}

function insideOf(chats: Asked[], rows: Row[], asPlayer: boolean, things?: Front['things']): Map<string, Inside> {
  return new Map(chats.map(({ thread, keys }): [string, Inside] => {
    const all = rows.filter((r) => r.thread_key === thread).map((r) => ({
      id: r.id as number, createdAt: r.created_at as string, spoiler: Boolean(r.spoiler), root: isRoot(r), author: toAuthor(r.author as Row, r.author_id as string),
      line: sayVideos(firstLine({ body: r.body as string, spoiler: false, pictures: pictures(r) }) || (r.poll ? 'A poll' : '')),
    }));
    const root = rows.find((r) => isRoot(r) && r.thread_key === thread), holds = root ? holdsIn(root) : [], hold = holds[0];
    return [thread, {
      post: root ? toMessage(root, toAuthor(root.author as Row, root.author_id as string)) : null, hold, rest: restOf(holds),
      thing: hold?.kind === 'card' ? things?.[refKey(hold.ref)] : undefined,
      ...(keys && { entry: rows.length ? things?.[refKey({ game: (root ?? rows[0]).game_id as string, key: thread })] : undefined }),
      votes: ((root?.votes ?? []) as Row[]).filter((v) => !(asPlayer && isSeed(v.profile_id as string))).sort((x, y) => (x.voted_at as string).localeCompare(y.voted_at as string))
        .map((v) => { const p = toAuthor(v.profile as Row, v.profile_id as string); return { choice: v.choice as number, by: p.id, name: p.name, avatarUrl: p.avatarUrl }; }),
      // A spoiler's words don't show here, so it isn't a message worth showing either.
      said: all.filter((m) => !m.root && !m.spoiler && m.line).slice(0, FEED.lead).reverse(),
      people: talking(all),
    }];
  }));
}

const NOTHING = new Map<string, never>();

/** How many messages the chats about these builds have, by build. An entry's chat may still be kept under its update's name.
 *  `asPlayer`, here and below: as in loadPosts (usePosts.ts). */
export function useBuildChats(builds: { id: string; card: string | null }[], asPlayer = false): Map<string, number> {
  const [had, setHad] = useState<{ asPlayer: boolean; counts: Map<string, number> } | null>(null);
  const keys = builds.flatMap((b) => [`draft:${b.id}`, ...(b.card ? [`card:${b.card}`] : [])]).sort().join();
  useEffect(() => {
    const db = browserClient();
    if (!keys || !db) return;
    let gone = false;
    if (signedOut() && !asPlayer) {
      // They came with the conversations.
      askedFront().then((came) => { if (came && !gone) setHad({ asPlayer, counts: new Map(Object.entries(came.talk)) }); else if (!gone) ask(); });
      return () => { gone = true; };
    }
    ask();
    return () => { gone = true; };
    function ask() { db!.from('chat_messages').select(asPlayer ? 'thread_key, author_id' : 'thread_key').in('thread_key', keys.split(',')).eq('kind', 'chat').is('removed_at', null).limit(1000).then(({ data }) => {
      if (gone) return;
      const n = new Map<string, number>();
      for (const r of (data ?? []) as unknown as { thread_key: string; author_id?: string }[]) if (!isSeed(r.author_id ?? '')) n.set(r.thread_key, (n.get(r.thread_key) ?? 0) + 1);
      setHad({ asPlayer, counts: n });
    }, () => {}); }
  }, [keys, asPlayer]);
  const counts: Map<string, number> = had?.asPlayer === asPlayer ? had.counts : NOTHING;
  return new Map(builds.map((b) => [b.id, (counts.get(`draft:${b.id}`) ?? 0) + (counts.get(`card:${b.card}`) ?? 0)]));
}

/** What's inside these posts, read again when one of them has something new. `ready`: read, or can't be: the posts then
 *  show without it. What was read as someone else is dropped at once, not when the next read lands. `came`: read already, as these posts are now. */
export function useFeedPosts(posts: Post[], asPlayer = false, came?: Map<string, Inside>): { inside: Map<string, Inside>; ready: boolean } {
  const [had, setHad] = useState<{ asPlayer: boolean; inside: Map<string, Inside> } | null>(came ? { asPlayer, inside: came } : null);
  const chats = JSON.stringify(posts.map(askedOf).sort((a, b) => a.id - b.id)), none = !posts.length, news = posts.map((p) => `${p.thread}@${p.id}/${p.lastAt}/${p.replies}`).sort().join();
  const have = useRef(came ? news : '');
  useEffect(() => {
    if (none || have.current === news) return;
    have.current = '';
    let gone = false;
    readInside(JSON.parse(chats) as Asked[], asPlayer).then(
      (inside) => { if (!gone) setHad({ asPlayer, inside }); },
      () => { if (!gone) setHad((h) => (h?.asPlayer === asPlayer ? h : { asPlayer, inside: NOTHING })); },
    );
    return () => { gone = true; };
  }, [chats, none, news, asPlayer]);
  const now = had?.asPlayer === asPlayer ? had : null;
  return { inside: now?.inside ?? NOTHING, ready: Boolean(now) || none };
}
