'use client';

import { browserClient } from '@/lib/supabase/browser';
import { placeOf, type Place } from '@/lib/chat-data';
import { splitPost } from '@/lib/forum';

/** A pinned post of any forum: a game's starter threads are its first pins (docs/forums.md, "Pins"). */
export interface Starter { thread: string; place: Place; title: string; topic: { key: string; name: string } | null }

/** Every forum's pins, the newest first: what the forum home offers while nothing is busy. */
export async function loadStarters(): Promise<Starter[]> {
  const db = browserClient();
  if (!db) return [];
  const { data, error } = await db.from('pinned_posts').select('message_id, scope, game_id, message:chat_messages(body, removed_at, topic:chat_topics(key, name))')
    .order('created_at', { ascending: false }).order('message_id').limit(200);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { message_id: number; scope: string; game_id: string | null; message: { body: string; removed_at: string | null; topic: Starter['topic'] } | null }[]).flatMap((r) => {
    const place = placeOf(r.scope, r.game_id);
    return place && r.message && !r.message.removed_at ? [{ thread: `post:${r.message_id}`, place, title: splitPost(r.message.body).title, topic: r.message.topic }] : [];
  });
}
