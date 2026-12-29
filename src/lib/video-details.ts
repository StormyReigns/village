// What the village saved about YouTube videos (youtube_videos and youtube_channels), read by the browser and the server
// alike. Showing a video never asks YouTube: a pasted link and the daily job do (youtube.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { VideoInfo } from './videos.ts';

const COLUMNS = 'youtube_id, state, title, thumb_url, seconds, published_at, views, likes, channel:youtube_channels(id, name, handle, avatar_url, subscribers)';
/** Videos asked about at once: their ids go in the address. */
const IDS = 150;

type Row = Record<string, unknown>;

/** A saved row as the app uses it. */
export function toInfo(row: Row): VideoInfo {
  const c = (Array.isArray(row.channel) ? row.channel[0] : row.channel) as Row | null | undefined;
  if (row.state !== 'ok' || !row.title || !c) return { ok: false, reason: row.state === 'blocked' ? 'blocked' : 'gone' };
  const handle = c.handle as string | null, id = c.id as string;
  return {
    ok: true, title: row.title as string, thumb: (row.thumb_url as string) ?? null, seconds: (row.seconds as number) ?? null,
    publishedAt: (row.published_at as string) ?? null, views: (row.views as number) ?? null, likes: (row.likes as number) ?? null,
    channel: c.name as string, channelId: id, channelUrl: `https://www.youtube.com/${handle ? encodeURI(handle) : `channel/${id}`}`,
    avatar: (c.avatar_url as string) ?? null, subscribers: (c.subscribers as number) ?? null,
  };
}

/** What's saved about these videos, by YouTube id. One nothing is saved about isn't in it. */
export async function readDetails(db: SupabaseClient, ids: string[]): Promise<{ by: Map<string, VideoInfo>; error: { message: string; code?: string } | null }> {
  const unique = [...new Set(ids)], by = new Map<string, VideoInfo>();
  const parts = await Promise.all(Array.from({ length: Math.ceil(unique.length / IDS) }, (_, i) =>
    db.from('youtube_videos').select(COLUMNS).in('youtube_id', unique.slice(i * IDS, (i + 1) * IDS)).abortSignal(AbortSignal.timeout(10_000))));
  for (const { data } of parts) for (const row of (data ?? []) as unknown as Row[]) by.set(row.youtube_id as string, toInfo(row));
  return { by, error: parts.find((p) => p.error)?.error ?? null };
}
