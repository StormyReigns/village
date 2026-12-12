import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './app-data';
import { isVideoId, oembedUrl, toVideoInfo } from './videos';
import type { BuiltRow } from './just-built';

// What the village square reads beyond the apps themselves: the latest published Drafts (for
// "Just built" and its credits) and the latest videos (for the creators' row). Cached like the
// apps, so the front page still prerenders; a moderator publishing refreshes the builds.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

/** A published Draft and its game. */
export type GameBuiltRow = BuiltRow & { game_id: string };

/** The newest published Drafts across these games, with who wrote them. */
export async function recentBuilds(gameIds: string[]): Promise<GameBuiltRow[]> {
  'use cache';
  for (const id of gameIds) cacheTag(appTag(id));
  cacheLife('hours');
  if (!supabaseConfigured || !gameIds.length) return [];
  const { data, error } = await db().from('drafts')
    .select('id, game_id, action, block_key, decided_at, base_revision_id, card:cards(slug), author:profiles!drafts_author_id_fkey(display_name, username)')
    .in('game_id', gameIds).eq('status', 'stable').order('decided_at', { ascending: false }).limit(80);
  // The square still shows everything else if this can't be read.
  if (error) return [];
  return (data ?? []) as unknown as GameBuiltRow[];
}

/** A video on an entry, with its creator as YouTube names them. */
export interface CreditedVideo { id: string; youtubeId: string; start: number; card: string; title: string; channel: string; channelUrl: string | null }

/** The newest videos on these games' entries, each with its creator. Videos YouTube no longer knows are left out. */
export async function recentVideos(gameIds: string[], max = 12): Promise<CreditedVideo[]> {
  'use cache';
  cacheLife('hours');
  if (!supabaseConfigured || !gameIds.length) return [];
  const { data, error } = await db().from('videos')
    .select('id, youtube_id, start_seconds, card_id')
    .in('game_id', gameIds).eq('status', 'live').order('created_at', { ascending: false }).limit(max * 2);
  if (error) return [];
  const rows = ((data ?? []) as { id: string; youtube_id: string; start_seconds: number | null; card_id: string }[])
    .filter((r) => isVideoId(r.youtube_id));
  const found = await Promise.all(rows.map(async (r): Promise<CreditedVideo | null> => {
    try {
      const res = await fetch(oembedUrl(r.youtube_id), { headers: { accept: 'application/json' } });
      const info = toVideoInfo(res.status, res.ok ? await res.json().catch(() => null) : null);
      return info.ok ? { id: r.id, youtubeId: r.youtube_id, start: r.start_seconds ?? 0, card: r.card_id, title: info.title, channel: info.channel, channelUrl: info.channelUrl } : null;
    } catch { return null; }
  }));
  return found.filter((v): v is CreditedVideo => v !== null).slice(0, max);
}
