import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import { cacheLife } from 'next/cache';
import { STARTER_GAMES, type Game } from '@/data/games';
import { building } from './building';
import { GAMES_TAG } from './cache-tags';
import { readGames } from './games-read';
import { lastGood } from './last-good';

/** A build draws over a thousand pages, and each reads the list: each of its workers keeps it. */
async function readForBuild(): Promise<Game[]> {
  'use cache';
  const games = await readGames();
  // As long as a game's own Pages (app-data.ts). The list in the code, for when the database couldn't be read, only a minute or so.
  if (JSON.stringify(games) === JSON.stringify(STARTER_GAMES)) cacheLife('minutes'); else cacheLife('days');
  return games;
}

const list = lastGood<Game[]>();

/** An older list, shown while the newest can't be read: pages drawn from it are drawn again within a minute or so. */
async function forNow(games: Game[]): Promise<Game[]> {
  'use cache';
  cacheTag(GAMES_TAG);
  cacheLife('minutes');
  return games;
}

/**
 * Every game in the village, from the database (docs/games.md, slice 1). Anything a game's row is missing comes
 * from src/data/games.ts. Kept for days; changing a game refreshes it (GAMES_TAG). When it can't be read, this server's last
 * good list stands for a minute, then it's asked again; with none, it throws, and the page says "That didn't load" (error.tsx).
 * Never a shorter list: a game missing from it would be "not found" to everyone.
 */
export const getGames = cache(async (): Promise<Game[]> => {
  const { data, old } = await list(building() ? readForBuild : readGames, unstable_rethrow);
  return old ? forNow(data) : data;
});

/** One game by its address, or undefined. */
export async function findGame(id: string): Promise<Game | undefined> {
  return (await getGames()).find((g) => g.id === id);
}
