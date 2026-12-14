'use server';

import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { peekOf, type Peeked } from '@/lib/peek';

const ID = /^[a-z0-9-]{1,80}$/;

/**
 * Looks up one entry anywhere in a game, so a link inside a pop-up can open it in a pop-up on
 * top, without leaving the Page (src/components/app/Peek.tsx). Reads the same cached app data
 * the Pages use; returns null for anything that isn't an entry.
 */
export async function peekEntry(gameId: string, pageId: string, item: string): Promise<Peeked | null> {
  if (!ID.test(gameId) || !ID.test(pageId) || item.length > 200) return null;
  const game = await findGame(gameId);
  if (!game) return null;
  return peekOf(gameId, await getApp(gameId), pageId, item);
}
