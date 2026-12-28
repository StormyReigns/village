import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Page } from '@/data/pages';
import { pagesFromRows, type Row } from './app-rows';
import { appTag } from './cache-tags';
import { pack } from './pack';
import { allPages, type Result } from './review-load';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

/** A whole game, read from the database. */
export async function readPages(gameId: string): Promise<Page[]> {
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

/**
 * The same, packed small. Kept in the cache every copy of our server shares ('remote'), not in
 * each one's own memory: Vercel starts and stops copies all day, and each new one read whole games again, about 900 times
 * a day with one person on the site, most of all the database sent out (2026-12-27, docs/database-use.md).
 *
 * In a file of its own: what's kept outlives a deploy only while this file, and what it imports, stay the same.
 */
export async function readApp(gameId: string): Promise<string> {
  'use cache: remote';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  return pack(await readPages(gameId));
}
