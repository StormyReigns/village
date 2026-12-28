import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { STARTER_GAMES, type Game } from '@/data/games';
import { GAMES_TAG } from './cache-tags';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { gameFromRow } from './game-row';

/** The games in src/data/games.ts, for now: the database couldn't be read, so it's asked again within a minute or so. */
function starters(): Game[] {
  cacheLife('minutes');
  return STARTER_GAMES;
}

/** The games list from the database, kept in the cache every copy of our server shares (app-read.ts says why). */
export async function readGames(): Promise<Game[]> {
  'use cache: remote';
  cacheTag(GAMES_TAG);
  if (!supabaseConfigured) return starters();
  try {
    const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { data, error } = await db.from('games').select('*');
    if (error || !data) return starters();
    // Days, not hours: every page's shell reads this, and games rarely change. Changing one refreshes the tag.
    cacheLife('days');
    const starter = new Map(STARTER_GAMES.map((g) => [g.id, g]));
    const fromDb = data.flatMap((r) => { const g = gameFromRow(r, starter.get(r.id as string)); return g ? [g] : []; });
    // A starter game the database doesn't have yet still shows.
    const missing = STARTER_GAMES.filter((g) => !data.some((r) => r.id === g.id));
    return [...fromDb, ...missing].sort((a, b) => a.popularity - b.popularity || a.title.localeCompare(b.title));
  } catch {
    return starters();
  }
}
