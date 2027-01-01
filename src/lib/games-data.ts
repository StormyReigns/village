import 'server-only';
import { cache } from 'react';
import { cacheLife } from 'next/cache';
import { STARTER_GAMES, type Game } from '@/data/games';
import { building } from './building';
import { readGames } from './games-read';

/** A build draws over a thousand pages, and each reads the list: each of its workers keeps it. */
async function readForBuild(): Promise<Game[]> {
  'use cache';
  const games = await readGames();
  // As long as a game's own Pages (app-data.ts). The list in the code, for when the database couldn't be read, only a minute or so.
  if (JSON.stringify(games) === JSON.stringify(STARTER_GAMES)) cacheLife('minutes'); else cacheLife('days');
  return games;
}

/**
 * Every game in the village, from the database (docs/games.md, slice 1). Anything a game's row is missing comes
 * from src/data/games.ts, so the site looks the same before and after 20261130000000 is run, and a database
 * that can't be reached never takes the site down. Kept for days; changing a game refreshes it (GAMES_TAG).
 */
export const getGames = cache(async (): Promise<Game[]> => (building() ? readForBuild : readGames)());

/** One game by its address, or undefined. */
export async function findGame(id: string): Promise<Game | undefined> {
  return (await getGames()).find((g) => g.id === id);
}
