import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './cache-tags';
import { readBuilds, readVideos, type CreditedVideo, type GameBuiltRow, type Read } from './home-read';

export type { CreditedVideo, GameBuiltRow };

// What the village square reads beyond the apps themselves: the latest published Drafts (for
// "Just built" and its credits) and the latest videos (for the creators' row). Cached like the
// apps, so the front page still prerenders; a moderator publishing refreshes the builds.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

/** Kept for hours when all of it was read, else for about a minute, as builder credit is (keep in credits-data.ts). */
function keep<T>({ data, ok }: Read<T>): T {
  if (ok) cacheLife('hours'); else cacheLife('minutes');
  return data;
}

/** The newest published Drafts across these games, with who wrote them (home-read.ts). */
export async function recentBuilds(gameIds: string[]): Promise<GameBuiltRow[]> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  return keep(!supabaseConfigured || !gameIds.length ? { data: [], ok: true } : await readBuilds(db(), gameIds));
}

/** The pinned starter threads' posts (Build 37b, 20261231000000_starter_threads.sql), not what people pinned since. None until that has been run. */
export async function pinnedPosts(): Promise<number[]> {
  'use cache: remote';
  cacheLife('minutes');
  if (!supabaseConfigured) return [];
  const { data, error } = await db().from('pinned_posts').select('message_id').not('key', 'is', null).limit(200);
  return error ? [] : ((data ?? []) as { message_id: number }[]).map((r) => r.message_id);
}

/** Updates waiting for players to check, per game, for the gems (Build 20): one query for the whole page. */
export async function waitingCounts(gameIds: string[]): Promise<Record<string, number>> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  cacheLife('minutes');
  const out: Record<string, number> = Object.fromEntries(gameIds.map((id) => [id, 0]));
  if (!supabaseConfigured || !gameIds.length) return out;
  const { data, error } = await db().from('drafts').select('game_id, batch_id')
    .in('game_id', gameIds).in('status', ['checking', 'open']).limit(5000);
  if (error) return out;
  // A paste-in batch is one update, however many rows it holds.
  const batches = new Set<string>();
  for (const r of (data ?? []) as { game_id: string; batch_id: string | null }[]) {
    if (r.batch_id) { if (batches.has(r.batch_id)) continue; batches.add(r.batch_id); }
    out[r.game_id] = (out[r.game_id] ?? 0) + 1;
  }
  return out;
}

/** The newest videos on these games' entries, each with its creator (home-read.ts). */
export async function recentVideos(gameIds: string[], max = 12): Promise<CreditedVideo[]> {
  'use cache: remote';
  return keep(!supabaseConfigured || !gameIds.length ? { data: [], ok: true } : await readVideos(db(), gameIds, max));
}
