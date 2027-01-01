import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { STARTER_GAMES, type Game } from '@/data/games';
import { GAMES_TAG } from './cache-tags';
import { supabaseConfigured } from './supabase/config';
import { reader } from './supabase/reader';
import { gameFromRow } from './game-row';

/**
 * The games list from the database, kept in the cache every copy of our server shares (app-read.ts says why). Throws when it
 * can't be read or comes back empty, so a failure is never what's kept: getGames (games-data.ts) has the last good list.
 */
export async function readGames(): Promise<Game[]> {
  'use cache: remote';
  cacheTag(GAMES_TAG);
  // Days, not hours: every page's shell reads this, and games rarely change. Changing one refreshes the tag.
  cacheLife('days');
  // No database on this copy of the site: the games it comes with.
  if (!supabaseConfigured) return STARTER_GAMES;
  const { data, error } = await reader().from('games').select('*');
  if (error || !data?.length) throw new Error(`The games list couldn't be read: ${error?.message ?? 'it came back empty'}`);
  const starter = new Map(STARTER_GAMES.map((g) => [g.id, g]));
  // Only the database's: a game it doesn't give a visitor has been taken down (docs/staff.md, "Taking a game down").
  const games = data.flatMap((r) => { const g = gameFromRow(r, starter.get(r.id as string)); return g ? [g] : []; });
  return games.sort((a, b) => a.popularity - b.popularity || a.title.localeCompare(b.title));
}
