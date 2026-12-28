import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Page } from '@/data/pages';
import { pagesFromRows, type Row } from './app-rows';
import { allPages, type Result } from './review-load';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

/** The cache tag for a game's app. Publishing a Draft refreshes it (see src/app/actions.ts). */
export const appTag = (gameId: string) => `app:${gameId}`;

/**
 * A game's app: its Pages, their Blocks, and each entry's Stable revision. Cached, so
 * pages stay fast and prerendered; refreshed when a moderator publishes, and hourly
 * in case anything changed another way.
 */
export async function getApp(gameId: string): Promise<Page[]> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  if (!supabaseConfigured) return [];

  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const [p, b, e] = await Promise.all([
    db.from('app_pages').select('page_key, title, short, icon, tint, blurb').eq('game_id', gameId).order('position'),
    db.from('game_blocks').select('*')
      .eq('game_id', gameId).not('page_key', 'is', null).order('position'),
    // Page by page: one request brings 1000 entries at most, and Pokopia passed that (2026-12-27: 46 items never showed).
    allPages<Row>((from, to) => db.from('card_pointers')
      .select('updated_at, card:cards!inner(id, game_id, block_key, slug, position), revision:card_revisions(id, content)')
      .eq('channel', 'stable').eq('card.game_id', gameId).order('card_id').range(from, to) as unknown as PromiseLike<Result<Row>>),
  ]);
  const err = p.error ?? b.error ?? e.error;
  if (err) throw new Error(`Couldn't load the ${gameId} app: ${err.message}`);

  return pagesFromRows((p.data ?? []) as Row[], (b.data ?? []) as Row[], (e.data ?? []) as Row[]);
}
