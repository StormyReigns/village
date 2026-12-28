import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './cache-tags';
import { FALLBACK_DRAFTS, inWindow, type BannerRow } from './banner';
import type { EntryContent } from '@/data/pages/types';

// What the front page's banner reads (Build 19, docs/home.md): the entry Drafts published in the last burst of
// activity, and the hand-picked fallback set, each with the version it was written on and what went live. Cached
// like the apps and refreshed when a moderator publishes. Everything here was already public (drafts, revisions,
// draft_scores, profiles), so no SQL.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

/** Read at most this many from the burst: the banner shows 8, picked at random from these. */
const POOL = 40;

type Author = { display_name?: string | null; username?: string | null };
interface DraftRow {
  id: string; game_id: string; block_key: string; decided_at: string | null; base_revision_id: number | null;
  card: { slug: string } | null; author: Author | Author[] | null;
}

const SELECT = 'id, game_id, block_key, decided_at, base_revision_id, card:cards(slug), author:profiles!drafts_author_id_fkey(display_name, username)';

const byOf = (a: DraftRow['author']) => {
  const p = Array.isArray(a) ? a[0] : a;
  return { name: p?.display_name || p?.username || 'a villager', ...(p?.username ? { username: p.username } : {}) };
};

/** Drafts with their versions and checks, as banner rows. */
async function withContent(rows: DraftRow[]): Promise<BannerRow[]> {
  const ok = rows.filter((r) => r.card?.slug && r.decided_at);
  if (!ok.length) return [];
  const ids = ok.map((r) => r.id);
  const baseIds = ok.map((r) => r.base_revision_id).filter((x): x is number => x != null);
  const client = db();
  const [results, bases, scores] = await Promise.all([
    client.from('card_revisions').select('draft_id, content').in('draft_id', ids),
    baseIds.length ? client.from('card_revisions').select('id, content').in('id', baseIds) : Promise.resolve({ data: [], error: null }),
    client.from('draft_scores').select('draft_id, ups').in('draft_id', ids),
  ]);
  if (results.error || bases.error) return [];
  const result = new Map(((results.data ?? []) as { draft_id: string; content: EntryContent }[]).map((r) => [r.draft_id, r.content]));
  const base = new Map(((bases.data ?? []) as { id: number; content: EntryContent }[]).map((r) => [r.id, r.content]));
  const seen = new Map(((scores.data ?? []) as { draft_id: string; ups: number }[]).map((r) => [r.draft_id, Number(r.ups) || 0]));
  return ok.flatMap((r): BannerRow[] => {
    const after = result.get(r.id);
    if (!after) return [];
    const before = r.base_revision_id != null ? base.get(r.base_revision_id) : undefined;
    return [{
      id: r.id, gameId: r.game_id, blockKey: r.block_key, slug: r.card!.slug, decidedAt: r.decided_at!, by: byOf(r.author),
      ...(before ? { base: before } : {}), result: after, seen: seen.get(r.id) ?? 0,
    }];
  });
}

/** The entry Drafts published within WINDOW_HOURS of the newest one, and the fallback set. */
export async function bannerRows(gameIds: string[]): Promise<{ live: BannerRow[]; fallback: BannerRow[] }> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  if (!supabaseConfigured || !gameIds.length) { cacheLife('hours'); return { live: [], fallback: [] }; }
  const entryDrafts = () => db().from('drafts').select(SELECT).in('game_id', gameIds).eq('status', 'stable').eq('action', 'edit').not('card_id', 'is', null);
  const [recent, picked] = await Promise.all([
    entryDrafts().order('decided_at', { ascending: false }).limit(200),
    FALLBACK_DRAFTS.length ? entryDrafts().in('id', FALLBACK_DRAFTS) : Promise.resolve({ data: [], error: null }),
  ]);
  // One that couldn't be read is asked again within a minute or so: everyone shares this answer.
  if (recent.error || picked.error) cacheLife('minutes'); else cacheLife('hours');
  // The banner falls back to the hand-picked set, or shows its builders' side without cards, if this can't be read.
  const recentRows = recent.error ? [] : ((recent.data ?? []) as unknown as DraftRow[]);
  const window = inWindow(recentRows.filter((r) => r.decided_at).map((r) => ({ ...r, decidedAt: r.decided_at! }))).slice(0, POOL);
  const [live, fallback] = await Promise.all([
    withContent(window),
    withContent(picked.error ? [] : ((picked.data ?? []) as unknown as DraftRow[])),
  ]);
  return { live, fallback };
}
