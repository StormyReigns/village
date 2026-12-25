import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './app-data';
import { isVideoId, oembedUrl, toVideoInfo } from './videos';
import type { BuiltRow } from './just-built';
import type { EntryContent } from '@/data/pages/types';

// What the village square reads beyond the apps themselves: the latest published Drafts (for
// "Just built" and its credits) and the latest videos (for the creators' row). Cached like the
// apps, so the front page still prerenders; a moderator publishing refreshes the builds.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

/** A published Draft and its game, with the version it was written on and what went live (Just built says what
 *  changed, Build 20). Either may be missing: a new entry has no base. */
export type GameBuiltRow = BuiltRow & { game_id: string; before?: EntryContent; after?: EntryContent };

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
  const rows = (data ?? []) as unknown as GameBuiltRow[];
  // Their versions, for what changed: two queries for the whole shelf. Without them, rows keep their usual words.
  const entryRows = rows.filter((r) => (r.action ?? 'edit') === 'edit' && r.card);
  const baseIds = entryRows.map((r) => r.base_revision_id).filter((x): x is number => x != null);
  const client = db();
  const [after, before] = await Promise.all([
    entryRows.length ? client.from('card_revisions').select('draft_id, content').in('draft_id', entryRows.map((r) => r.id)) : Promise.resolve({ data: [], error: null }),
    baseIds.length ? client.from('card_revisions').select('id, content').in('id', baseIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const afterOf = new Map(((after.error ? [] : after.data ?? []) as { draft_id: string; content: EntryContent }[]).map((r) => [r.draft_id, r.content]));
  const beforeOf = new Map(((before.error ? [] : before.data ?? []) as { id: number; content: EntryContent }[]).map((r) => [r.id, r.content]));
  return rows.map((r) => {
    const a = afterOf.get(r.id), b = r.base_revision_id != null ? beforeOf.get(r.base_revision_id) : undefined;
    return { ...r, ...(a ? { after: a } : {}), ...(b ? { before: b } : {}) };
  });
}

/** The pinned starter threads' posts (Build 37b, 20261231000000_starter_threads.sql), not what people pinned since. None until that has been run. */
export async function pinnedPosts(): Promise<number[]> {
  'use cache';
  cacheLife('minutes');
  if (!supabaseConfigured) return [];
  const { data, error } = await db().from('pinned_posts').select('message_id').not('key', 'is', null).limit(200);
  return error ? [] : ((data ?? []) as { message_id: number }[]).map((r) => r.message_id);
}

/** Updates waiting for players to check, per game, for the gems (Build 20): one query for the whole page. */
export async function waitingCounts(gameIds: string[]): Promise<Record<string, number>> {
  'use cache';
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
