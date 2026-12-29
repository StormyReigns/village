// Asking YouTube about videos and their channels, and saving what it says (docs/blocks/videos.md, "What YouTube says").
// Only the site's server uses this: youtube-server.ts hands it the key and the database. It's apart so it's tested, with
// made-up answers (youtube.test.ts, scripts/check-youtube.mjs).
//
// YouTube counts requests: 10,000 a day are free. Asking about up to 50 videos, or 50 channels, is one.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isVideoId } from './videos.ts';

export const API = 'https://www.googleapis.com/youtube/v3';
export const AT_ONCE = 50;

/** As the database keeps them (20270109000000_youtube_details.sql). */
export interface ChannelRow { id: string; name: string; handle: string | null; avatar_url: string | null; subscribers: number | null }
export interface VideoRow {
  youtube_id: string; state: 'ok' | 'gone' | 'blocked'; channel_id?: string | null; title?: string | null; thumb_url?: string | null;
  seconds?: number | null; published_at?: string | null; views?: number | null; likes?: number | null;
}

type Json = Record<string, unknown>;
const obj = (x: unknown): Json => (x && typeof x === 'object' ? (x as Json) : {});
const text = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null);
/** A count YouTube gives as text. Missing (the creator hides it) stays missing, never 0. */
const count = (x: unknown) => (typeof x === 'string' && /^\d{1,15}$/.test(x) ? Number(x) : null);
const picture = (x: unknown) => { const u = text(obj(x).url, 501); return u && u.length <= 500 && u.startsWith('https://') ? u : null; };

/** YouTube's "PT1H2M3S" in seconds. Null while it's live or not out yet ("P0D"). */
export function lengthOf(iso: unknown): number | null {
  const m = typeof iso === 'string' ? /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso) : null;
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((n) => Number(n ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s || null;
}

/** One video as YouTube describes it. */
export function toVideo(item: unknown): (VideoRow & { channelName: string | null }) | null {
  const i = obj(item), id = i.id;
  if (typeof id !== 'string' || !isVideoId(id)) return null;
  const snippet = obj(i.snippet), status = obj(i.status), details = obj(i.contentDetails), stats = obj(i.statistics), thumbs = obj(snippet.thumbnails);
  const title = text(snippet.title, 200), channel = text(snippet.channelId, 40);
  const none = { youtube_id: id, channelName: null };
  if (status.privacyStatus === 'private' || ['deleted', 'failed', 'rejected'].includes(String(status.uploadStatus)) || !title || !channel) return { ...none, state: 'gone' };
  // The creator only allows it on YouTube, or it's for adults only, which YouTube won't play on other sites.
  if (status.embeddable === false || obj(details.contentRating).ytRating === 'ytAgeRestricted') return { ...none, state: 'blocked' };
  const at = typeof snippet.publishedAt === 'string' && !Number.isNaN(Date.parse(snippet.publishedAt)) ? snippet.publishedAt : null;
  return {
    youtube_id: id, state: 'ok', channel_id: channel, title, thumb_url: picture(thumbs.high) ?? picture(thumbs.medium) ?? picture(thumbs.default),
    seconds: lengthOf(details.duration), published_at: at, views: count(stats.viewCount), likes: count(stats.likeCount),
    channelName: text(snippet.channelTitle, 200),
  };
}

export function toChannel(item: unknown): ChannelRow | null {
  const i = obj(item), snippet = obj(i.snippet), stats = obj(i.statistics), thumbs = obj(snippet.thumbnails);
  const id = text(i.id, 40), name = text(snippet.title, 200), handle = text(snippet.customUrl, 100);
  if (!id || !name) return null;
  return {
    id, name, handle: handle?.startsWith('@') ? handle : null, avatar_url: picture(thumbs.medium) ?? picture(thumbs.default),
    subscribers: stats.hiddenSubscriberCount === true ? null : count(stats.subscriberCount),
  };
}

export interface Asked { channels: ChannelRow[]; videos: VideoRow[]; requests: number; failed: string[] }

/**
 * What YouTube says about these videos and who made them, 50 at a time. A request YouTube doesn't answer isn't an answer
 * about the videos in it: they're left out (`failed` says why) and stay as they were. Neither the key nor an address with
 * it in is ever part of an error: it goes in a header.
 */
export async function askYouTube(ids: string[], { key, ask = fetch }: { key: string; ask?: typeof fetch }): Promise<Asked> {
  const out: Asked = { channels: [], videos: [], requests: 0, failed: [] };
  const items = async (what: 'videos' | 'channels', parts: string, some: string[]): Promise<unknown[] | null> => {
    out.requests++;
    try {
      const res = await ask(`${API}/${what}?part=${parts}&maxResults=${AT_ONCE}&id=${some.join(',')}`, { headers: { 'x-goog-api-key': key, accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) { out.failed.push(`${what}: YouTube answered ${res.status}`); return null; }
      const list = obj(await res.json()).items;
      return Array.isArray(list) ? list : [];
    } catch { out.failed.push(`${what}: no answer`); return null; }
  };
  const batches = (list: string[]) => Array.from({ length: Math.ceil(list.length / AT_ONCE) }, (_, i) => list.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

  const found: (VideoRow & { channelName: string | null })[] = [];
  for (const some of batches([...new Set(ids.filter(isVideoId))])) {
    const list = await items('videos', 'snippet,contentDetails,statistics,status', some);
    if (!list) continue;
    // Many videos and not one known: that's YouTube having a bad day, not all of them deleted at once.
    if (!list.length && some.length >= 5) { out.failed.push('videos: YouTube knew none of them'); continue; }
    const by = new Map(list.flatMap((x) => { const v = toVideo(x); return v ? [[v.youtube_id, v] as const] : []; }));
    // Private and deleted videos are simply missing from the answer.
    for (const id of some) found.push(by.get(id) ?? { youtube_id: id, state: 'gone', channelName: null });
  }

  const known = new Map<string, ChannelRow>();
  for (const some of batches([...new Set(found.flatMap((v) => v.channel_id ?? []))])) {
    const list = await items('channels', 'snippet,statistics', some);
    if (!list) continue;
    for (const x of list) { const c = toChannel(x); if (c) known.set(c.id, c); }
    // A channel YouTube left out still made the video: its name comes with the video.
    for (const id of some) {
      const name = found.find((v) => v.channel_id === id)?.channelName;
      if (!known.has(id) && name) known.set(id, { id, name, handle: null, avatar_url: null, subscribers: null });
    }
  }
  out.channels = [...known.values()];
  // Without its channel there's no credit to show, so such a video waits for the next time.
  for (const v of found) {
    const row: VideoRow & { channelName?: string | null } = { ...v };
    delete row.channelName;
    if (row.state !== 'ok' || known.has(row.channel_id!)) out.videos.push(row);
  }
  return out;
}

export interface Written { channels: number; videos: number; deleted: number }

/** Saves an answer. The database writes only the rows that changed. */
export async function saveYouTube(db: SupabaseClient, asked: Pick<Asked, 'channels' | 'videos'>, tidy = false): Promise<Written> {
  const { data, error } = await db.rpc('save_youtube', { p_channels: asked.channels, p_videos: asked.videos, p_tidy: tidy });
  if (error) throw new Error(`save_youtube: ${error.message}`);
  const r = obj(Array.isArray(data) ? data[0] : data);
  return { channels: Number(r.channels_written ?? 0), videos: Number(r.videos_written ?? 0), deleted: Number(r.deleted ?? 0) };
}

export interface Refreshed { asked: number; requests: number; written: Written; gone: number; /** Videos whose place in the ranking moved. */ scored: number; failed: string[] }

/** The daily job: every video in the app, asked about again. With no videos it stops before asking YouTube anything. */
export async function refreshVideos(db: SupabaseClient, how: { key: string; ask?: typeof fetch }): Promise<Refreshed> {
  const { data, error } = await db.rpc('videos_to_refresh');
  if (error) throw new Error(`videos_to_refresh: ${error.message}`);
  const ids = (data ?? []) as string[];
  if (!ids.length) return { asked: 0, requests: 0, written: { channels: 0, videos: 0, deleted: 0 }, gone: 0, scored: 0, failed: [] };
  const got = await askYouTube(ids, how);
  const written = await saveYouTube(db, got, true);
  // The ranking, from the new numbers and what players here did since yesterday (docs/blocks/videos.md, "Ranking").
  const ranked = await db.rpc('score_videos');
  if (ranked.error) got.failed.push(`score_videos: ${ranked.error.message}`);
  return { asked: ids.length, requests: got.requests, written, gone: got.videos.filter((v) => v.state !== 'ok').length, scored: Number(ranked.data ?? 0), failed: got.failed };
}
