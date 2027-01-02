'use client';

import { startTransition, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { askedFront, signedOut } from '@/components/asked';
import { postsIn, type Post } from '@/components/forum/usePosts';
import { FEED, feedPager, homeChat, type FeedPart } from '@/lib/home-feed';
import { learnFront, readInside, type Inside } from './useFeedPosts';

// The front page's conversations as they keep coming (Build 92, docs/home.md, "They keep going"): the first ones, and FEED.rows more each time the
// reader nears the end. What's drawn keeps its place: new talk changes a card's words, never the order under a reader who has gone down the page.

/** How far down the page still counts as its top, where the newest order may be shown. */
const TOP_PX = 160;
const SAME = <T extends { id: number }>(a: T[], b: T[]) => a.length === b.length && a.every((x, i) => x.id === b[i].id);

/** More of them, read whole before they're drawn: nothing in them comes in later. */
export interface Batch { posts: Post[]; inside: Map<string, Inside> }
interface Deck { of: string; first: Post[]; more: Batch[]; over: boolean; failed: boolean }

/** A part of the list everyone signed out shares. */
async function part(p: FeedPart): Promise<Post[]> {
  const came = await askedFront(p);
  if (!came) throw new Error('offline');
  learnFront(came);
  return postsIn(came.list);
}

/** `known`: the posts, and whose games come first, are settled. `whole`: every post there is for this reader is in `posts` (signed in). */
export function useFeed({ posts, known, whole, pins, mine, games, asPlayer }: { posts: Post[]; known: boolean; whole: boolean; pins: number[]; mine: string[]; games: string[]; asPlayer: boolean }) {
  const { rows, quiet } = useMemo(() => (known ? homeChat(posts, pins, mine, games) : { rows: [], quiet: false }), [known, posts, pins, mine, games]);
  // What was read as one reader is never shown to another.
  const of = known ? `${asPlayer} ${signedOut()}` : '';
  const [deck, setDeck] = useState<Deck | null>(null);
  const pager = useRef<{ deck: Post[]; next: ReturnType<typeof feedPager<Post>> } | null>(null), busy = useRef(false);

  useLayoutEffect(() => {
    if (!of) return;
    const first = rows.slice(0, FEED.rows), top = window.scrollY < TOP_PX;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- where the reader is on the page decides, and only the browser knows
    setDeck((d) => (!d || d.of !== of || (top && !SAME(d.first, first)) ? { of, first, more: [], over: false, failed: false } : d));
  }, [of, rows]);
  const on = deck?.of === of ? deck : null;

  const more = useCallback(async () => {
    if (!on || on.over || busy.current || (signedOut() ? false : !whole)) return;
    busy.current = true;
    const first = on.first;
    try {
      if (pager.current?.deck !== first) {
        const drawn = first.map((p) => p.id), asks = signedOut() && !asPlayer && (await askedFront())?.more !== false;
        pager.current = { deck: first, next: feedPager(rows, mine, drawn, asks ? part : undefined) };
      }
      const { rows: came, over } = await pager.current.next();
      const inside = came.length ? await readInside(came.map((p) => p.thread), asPlayer).catch(() => new Map<string, Inside>()) : new Map<string, Inside>();
      // Drawn in between whatever the reader is doing, so scrolling goes on.
      startTransition(() => setDeck((d) => (d?.first === first ? { ...d, more: came.length ? [...d.more, { posts: came, inside }] : d.more, over, failed: false } : d)));
    } catch {
      setDeck((d) => (d?.first === first ? { ...d, failed: true } : d));
    } finally {
      busy.current = false;
      // The list began again meanwhile, and was told to wait: now it may ask.
      setDeck((d) => (d && d.first !== first ? { ...d } : d));
    }
  }, [on, whole, rows, mine, asPlayer]);

  // As each is now. Signed in, one that's no longer in the list was removed.
  const now = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]), out = signedOut();
  const fresh = useCallback((list: Post[]) => list.flatMap((p) => now.get(p.id) ?? (out ? p : [])), [now, out]);
  const first = useMemo(() => (on ? fresh(on.first) : []), [on, fresh]);
  const batches = useMemo(() => (on?.more ?? []).map((b) => ({ ...b, posts: fresh(b.posts) })), [on, fresh]);
  return { settled: Boolean(on), first, batches, quiet, over: on?.over ?? false, failed: on?.failed ?? false, more };
}
