'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { MESSAGE, THREAD_MAX } from '@/lib/early-chat';
import { avatarOf } from '@/lib/avatar';
import { shownReplies } from '@/lib/home-feed';
import { firstLine, nameRefs } from '@/components/forum/linked';
import type { Person, Post } from '@/components/forum/usePosts';

// What the home's posts show besides their title (Build 37, docs/home.md): the first picture, and the replies worth
// reading, the most liked and the newest.

export interface Picture { path: string; w: number; h: number }
export interface Reply { id: number; author: Person; line: string; at: string; reactions: number }
export interface Inside { picture: Picture | null; poll: string[]; replies: { reply: Reply; top: boolean }[] }

type Row = Record<string, unknown>;

async function read(threads: string[]): Promise<Map<string, Inside>> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const { data, error } = await db.from('chat_messages').select(MESSAGE).in('thread_key', threads).is('removed_at', null).order('id', { ascending: false }).limit(THREAD_MAX);
  if (error) throw error;
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.kind !== 'system');
  const said = rows.filter((r) => `post:${r.id}` !== r.thread_key);
  const [liked] = await Promise.all([
    said.length ? db.from('chat_reactions').select('message_id').in('message_id', said.map((r) => r.id as number)) : null,
    nameRefs(said.filter((r) => !r.spoiler).map((r) => r.body as string)).catch(() => {}),
  ]);
  const reactions = new Map<number, number>();
  for (const r of (liked?.data ?? []) as { message_id: number }[]) reactions.set(r.message_id, (reactions.get(r.message_id) ?? 0) + 1);
  return new Map(threads.map((thread) => {
    const root = rows.find((r) => `post:${r.id}` === thread);
    // A spoiler's words don't show here, so it isn't a reply worth showing either. Nor is anything inside a spoiler post.
    const replies = root?.spoiler ? [] : said.filter((r) => r.thread_key === thread && !r.spoiler).map((r): Reply => {
      const a = r.author as Row | null, username = (a?.username as string) ?? 'villager', id = r.id as number;
      return {
        id, at: r.created_at as string, reactions: reactions.get(id) ?? 0,
        author: { id: r.author_id as string, username, name: (a?.display_name as string) || username, avatarUrl: avatarOf(a) },
        line: firstLine({ body: r.body as string, spoiler: false, pictures: (r.attachments as Picture[] | null)?.length ?? 0 }) || (r.poll ? 'A poll' : ''),
      };
    }).filter((r) => r.line);
    const options = (root?.poll as { options?: { text?: string }[] } | null)?.options ?? [];
    return [thread, {
      picture: root && !root.spoiler ? (root.attachments as Picture[] | null)?.[0] ?? null : null,
      poll: root && !root.spoiler ? options.flatMap((o) => (o.text ? [o.text] : [])) : [],
      replies: shownReplies(replies),
    }];
  }));
}

/** How many messages the chats about these builds have, by build. An entry's chat may still be kept under its update's name. */
export function useBuildChats(builds: { id: string; card: string | null }[]): Map<string, number> {
  const [counts, setCounts] = useState(new Map<string, number>());
  const keys = builds.flatMap((b) => [`draft:${b.id}`, ...(b.card ? [`card:${b.card}`] : [])]).sort().join();
  useEffect(() => {
    const db = browserClient();
    if (!keys || !db) return;
    let gone = false;
    db.from('chat_messages').select('thread_key').in('thread_key', keys.split(',')).eq('kind', 'chat').is('removed_at', null).limit(1000).then(({ data }) => {
      if (gone) return;
      const n = new Map<string, number>();
      for (const r of (data ?? []) as { thread_key: string }[]) n.set(r.thread_key, (n.get(r.thread_key) ?? 0) + 1);
      setCounts(n);
    }, () => {});
    return () => { gone = true; };
  }, [keys]);
  return new Map(builds.map((b) => [b.id, (counts.get(`draft:${b.id}`) ?? 0) + (counts.get(`card:${b.card}`) ?? 0)]));
}

/** What's inside these posts, read again when one of them has something new. `ready`: read, or can't be: the posts then
 *  show without it. */
export function useFeedPosts(posts: Post[]): { inside: Map<string, Inside>; ready: boolean } {
  const [inside, setInside] = useState(new Map<string, Inside>());
  const [ready, setReady] = useState(false);
  const threads = posts.map((p) => p.thread).sort().join(), news = posts.map((p) => `${p.thread}@${p.lastAt}/${p.replies}`).sort().join();
  useEffect(() => {
    if (!threads) return;
    let gone = false;
    read(threads.split(',')).then((m) => { if (!gone) setInside(m); }, () => {}).finally(() => { if (!gone) setReady(true); });
    return () => { gone = true; };
  }, [threads, news]);
  return { inside, ready: ready || !threads };
}
