'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { draftThread, type ThreadKey } from '@/lib/threads';

// How many messages each entry's and Block's chat has, for the small bubble on it (Talk.tsx; docs/forums.md, "Ways in").
// Everything on the page asks at once, so a Timeline of forty steps is one question to the database, not forty.

interface Store { counts: Map<ThreadKey, number>; want: Map<ThreadKey, string[]>; timer: ReturnType<typeof setTimeout> | null; version: number; listeners: Set<() => void> }
const stores = new Map<string, Store>();
function storeOf(gameId: string): Store {
  let s = stores.get(gameId);
  if (!s) stores.set(gameId, (s = { counts: new Map(), want: new Map(), timer: null, version: 0, listeners: new Set() }));
  return s;
}

function ask(gameId: string, key: ThreadKey, draftIds: string[]) {
  const s = storeOf(gameId);
  s.want.set(key, draftIds);
  s.timer ??= setTimeout(() => { s.timer = null; load(gameId).catch((err) => console.warn('Chat counts not loaded:', err)); }, 0);
}

const MOST = 1000;

async function load(gameId: string) {
  const s = storeOf(gameId), db = browserClient(), want = new Map(s.want);
  s.want.clear();
  if (!db) return;
  // A message may be stored under an update of the thing rather than the thing itself: an entry's waiting ones, and a
  // Block's setups (src/lib/threads.ts, draftThread).
  const owner = new Map([...want].flatMap(([key, ids]) => ids.map((id) => [id, key] as const)));
  const blocks = [...want.keys()].filter((k) => k.startsWith('block:')).map((k) => k.slice(6));
  if (blocks.length) {
    const { data, error } = await db.from('drafts').select('id, card_id, block_key, action, status').eq('game_id', gameId).in('block_key', blocks).in('action', ['setup', 'add_block', 'add_page']);
    if (error) throw new Error(error.message);
    for (const d of data ?? []) {
      const key = draftThread({ id: d.id, cardId: d.card_id, action: d.action, status: d.status, blockKey: d.block_key });
      if (want.has(key)) owner.set(d.id, key);
    }
  }
  const ids = [...owner.keys()], keys = [...want.keys(), ...ids.map((id) => `draft:${id}`)];
  const or = [`thread_key.in.(${keys.join(',')})`, ...(ids.length ? [`linked_draft_id.in.(${ids.join(',')})`] : [])].join(',');
  const counts = new Map([...want.keys()].map((k) => [k, 0]));
  // Players' words, not notes. The database answers a thousand at a time.
  for (let from = 0; from < 10 * MOST; from += MOST) {
    const { data, error } = await db.from('chat_messages').select('id, thread_key, linked_draft_id').eq('game_id', gameId).eq('kind', 'chat').is('removed_at', null).or(or)
      .order('id', { ascending: false }).range(from, from + MOST - 1);
    if (error) throw new Error(error.message);
    for (const m of data ?? []) {
      const at = m.thread_key as string | null, linked = m.linked_draft_id as string | null;
      const key = at && counts.has(at) ? at : (at?.startsWith('draft:') && owner.get(at.slice(6))) || (linked && owner.get(linked));
      if (key) counts.set(key, counts.get(key)! + 1);
    }
    if ((data?.length ?? 0) < MOST) break;
  }
  for (const [k, n] of counts) s.counts.set(k, n);
  s.version++;
  s.listeners.forEach((l) => l());
}

/** The number of messages in a chat (null until it's known), and a way to count again. `key` null: not asked. */
export function useTalkCount(gameId: string, key: ThreadKey | null, draftIds: string): [number | null, () => void] {
  const s = storeOf(gameId);
  // Version 0 is what the server knew: nothing, even if the count is here already (waiting.ts).
  const version = useSyncExternalStore((l) => { s.listeners.add(l); return () => { s.listeners.delete(l); }; }, () => s.version, () => 0);
  const again = useCallback(() => { if (key) ask(gameId, key, draftIds ? draftIds.split(',') : []); }, [gameId, key, draftIds]);
  useEffect(again, [again]);
  return [key && version ? s.counts.get(key) ?? null : null, again];
}
