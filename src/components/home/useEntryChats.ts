'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { askedFront, signedOut } from '@/components/asked';
import { chatAsPost, type Post } from '@/components/forum/usePosts';
import { ASKED_S } from '@/lib/asked';
import { onReturn } from '@/lib/catch-up';
import { keep, recall } from '@/lib/chat-kept';
import { readEntryChats, type EntryChat } from '@/lib/front';
import { browserClient } from '@/lib/supabase/browser';
import { onWhose } from '@/lib/whose';

const KEPT = 'entry-chats', NONE: Post[] = [];

/** Entries' own chats that hold a poll or a picture, for the front page (Build 93, docs/home.md, "An entry's chat"). Signed out they came with the
 *  conversations. Read again on coming back to the tab, once a minute at most; no live line of their own. Can't be had: the posts do without.
 *  `ready`: read, can't be, or as this device last had them. */
export function useEntryChats(asPlayer: boolean): { chats: Post[]; ready: boolean } {
  const [chats, setChats] = useState<Post[] | null>(null), readAt = useRef(0), turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    readAt.current = Date.now();
    const ours = asPlayer || !signedOut() ? undefined : await askedFront().catch(() => undefined);
    let came: EntryChat[] | null = ours ? ours.chats ?? [] : null;
    if (!came) {
      const db = browserClient();
      came = db && await readEntryChats(db).catch(() => null);
    }
    if (turn.current !== mine) return;
    if (came && !ours) keep(KEPT, came);
    setChats((had) => (came ? came.map(chatAsPost) : had ?? NONE));
  }, [asPlayer]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reading what this device kept, after hydration
  useLayoutEffect(() => { const had = signedOut() ? null : recall<EntryChat[]>(KEPT); if (had) setChats((c) => c ?? had.map(chatAsPost)); }, []);
  useEffect(() => {
    load();
    let out = signedOut();
    const stop = [onReturn(() => Date.now() - readAt.current > ASKED_S * 1000, load), onWhose(() => { const was = out; out = signedOut(); if (was !== out) load(); })];
    return () => stop.forEach((s) => s());
  }, [load]);
  return { chats: chats ?? NONE, ready: chats !== null };
}
