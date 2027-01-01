'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { MESSAGE, THREAD_MAX } from '@/lib/early-chat';
import { avatarOf } from '@/lib/avatar';
import { FEED, talking } from '@/lib/home-feed';
import { isSeed } from '@/lib/seed-lines';
import { firstLine, nameRefs } from '@/components/forum/linked';
import type { Person, Post } from '@/components/forum/usePosts';

// What the home's posts show besides their title (Builds 37 and 45, docs/home.md): the latest things said in them, who's
// talking, and the first picture or poll.

export interface Picture { path: string; w: number; h: number }
export interface Said { id: number; author: Person; line: string; createdAt: string }
export interface Inside {
  picture: Picture | null; poll: string[];
  /** The latest replies, oldest first. */
  said: Said[];
  /** Who has spoken in the last day, the latest first, when it's more than one person. */
  people: Person[];
}

type Row = Record<string, unknown>;

async function read(threads: string[], asPlayer: boolean): Promise<Map<string, Inside>> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const { data, error } = await db.from('chat_messages').select(MESSAGE).in('thread_key', threads).is('removed_at', null).order('id', { ascending: false }).limit(THREAD_MAX);
  if (error) throw error;
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.kind !== 'system' && !(asPlayer && isSeed(r.author_id as string)));
  await nameRefs(rows.filter((r) => !r.spoiler).map((r) => r.body as string)).catch(() => {});
  return new Map(threads.map((thread) => {
    const all = rows.filter((r) => r.thread_key === thread).map((r) => {
      const a = r.author as Row | null, username = (a?.username as string) ?? 'villager';
      return {
        id: r.id as number, createdAt: r.created_at as string, spoiler: Boolean(r.spoiler), root: `post:${r.id}` === thread,
        author: { id: r.author_id as string, username, name: (a?.display_name as string) || username, avatarUrl: avatarOf(a) },
        line: firstLine({ body: r.body as string, spoiler: false, pictures: (r.attachments as Picture[] | null)?.length ?? 0 }) || (r.poll ? 'A poll' : ''),
      };
    });
    const root = rows.find((r) => `post:${r.id}` === thread);
    const options = (root?.poll as { options?: { text?: string }[] } | null)?.options ?? [];
    return [thread, {
      picture: (root?.attachments as Picture[] | null)?.[0] ?? null,
      poll: options.flatMap((o) => (o.text ? [o.text] : [])),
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
    db.from('chat_messages').select(asPlayer ? 'thread_key, author_id' : 'thread_key').in('thread_key', keys.split(',')).eq('kind', 'chat').is('removed_at', null).limit(1000).then(({ data }) => {
      if (gone) return;
      const n = new Map<string, number>();
      for (const r of (data ?? []) as unknown as { thread_key: string; author_id?: string }[]) if (!isSeed(r.author_id ?? '')) n.set(r.thread_key, (n.get(r.thread_key) ?? 0) + 1);
      setHad({ asPlayer, counts: n });
    }, () => {});
    return () => { gone = true; };
  }, [keys, asPlayer]);
  const counts: Map<string, number> = had?.asPlayer === asPlayer ? had.counts : NOTHING;
  return new Map(builds.map((b) => [b.id, (counts.get(`draft:${b.id}`) ?? 0) + (counts.get(`card:${b.card}`) ?? 0)]));
}

/** What's inside these posts, read again when one of them has something new. `ready`: read, or can't be: the posts then
 *  show without it. What was read as someone else is dropped at once, not when the next read lands. */
export function useFeedPosts(posts: Post[], asPlayer = false): { inside: Map<string, Inside>; ready: boolean } {
  const [had, setHad] = useState<{ asPlayer: boolean; inside: Map<string, Inside> } | null>(null);
  const threads = posts.map((p) => p.thread).sort().join(), news = posts.map((p) => `${p.thread}@${p.lastAt}/${p.replies}`).sort().join();
  useEffect(() => {
    if (!threads) return;
    let gone = false;
    read(threads.split(','), asPlayer).then(
      (inside) => { if (!gone) setHad({ asPlayer, inside }); },
      () => { if (!gone) setHad((h) => (h?.asPlayer === asPlayer ? h : { asPlayer, inside: NOTHING })); },
    );
    return () => { gone = true; };
  }, [threads, news, asPlayer]);
  const now = had?.asPlayer === asPlayer ? had : null;
  return { inside: now?.inside ?? NOTHING, ready: Boolean(now) || !threads };
}
