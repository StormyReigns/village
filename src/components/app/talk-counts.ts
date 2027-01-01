'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { asked, signedOut } from '@/components/asked';
import { countTalk } from '@/lib/asked';
import { browserClient } from '@/lib/supabase/browser';
import type { ThreadKey } from '@/lib/threads';

// How many messages each entry's and Block's chat has, for the small bubble on it (Talk.tsx; docs/forums.md, "Ways in").
// Everything on the page asks at once, so a Timeline of forty steps is one question to the database, not forty.

interface Store { counts: Map<ThreadKey, number>; want: Map<ThreadKey, string[]>; /** Something was said: as it is this moment. */ fresh: boolean; timer: ReturnType<typeof setTimeout> | null; version: number; listeners: Set<() => void> }
const stores = new Map<string, Store>();
function storeOf(gameId: string): Store {
  let s = stores.get(gameId);
  if (!s) stores.set(gameId, (s = { counts: new Map(), want: new Map(), fresh: false, timer: null, version: 0, listeners: new Set() }));
  return s;
}

function ask(gameId: string, key: ThreadKey, draftIds: string[], fresh = false) {
  const s = storeOf(gameId);
  s.fresh ||= fresh;
  s.want.set(key, draftIds);
  s.timer ??= setTimeout(() => { s.timer = null; load(gameId).catch((err) => console.warn('Chat counts not loaded:', err)); }, 0);
}

async function load(gameId: string) {
  const s = storeOf(gameId), db = browserClient(), want = new Map(s.want), fresh = s.fresh;
  s.want.clear();
  s.fresh = false;
  if (!db) return;
  // Signed out, a Page's Blocks' chats come from the one answer everyone gets. An opened entry's is counted here.
  const shared = fresh || !signedOut() ? [] : [...want].filter(([k, ids]) => k.startsWith('block:') && !ids.length).map(([k]) => k);
  for (const k of shared) want.delete(k);
  const say = (counts: Iterable<[ThreadKey, number]>) => {
    for (const [k, n] of counts) s.counts.set(k, n);
    s.version++;
    s.listeners.forEach((l) => l());
  };
  await Promise.all([
    shared.length && asked('talk', { game: gameId, blocks: shared.map((k) => k.slice(6)) }).then((c) => say(Object.entries(c))),
    want.size && countTalk(db, gameId, want).then(say),
  ]);
}

/** The number of messages in a chat (null until it's known), and a way to count again. `key` null: not asked. */
export function useTalkCount(gameId: string, key: ThreadKey | null, draftIds: string): [number | null, () => void] {
  const s = storeOf(gameId);
  // Version 0 is what the server knew: nothing, even if the count is here already (waiting.ts).
  const version = useSyncExternalStore((l) => { s.listeners.add(l); return () => { s.listeners.delete(l); }; }, () => s.version, () => 0);
  const count = useCallback((fresh: boolean) => { if (key) ask(gameId, key, draftIds ? draftIds.split(',') : [], fresh); }, [gameId, key, draftIds]);
  useEffect(() => count(false), [count]);
  const again = useCallback(() => count(true), [count]);
  return [key && version ? s.counts.get(key) ?? null : null, again];
}
