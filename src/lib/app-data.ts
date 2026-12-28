import 'server-only';
import { cache } from 'react';
import type { Page } from '@/data/pages';
import { readApp } from './app-read';
import { building } from './building';
import { opener } from './pack';

/** A build draws over a thousand pages from the same few games: each of its workers keeps what it read. */
async function readForBuild(gameId: string): Promise<Uint8Array> {
  'use cache';
  return readApp(gameId);
}

const open = opener<Page[]>();

/**
 * A game's app: its Pages, their Blocks, and each entry's Stable revision. Kept (app-read.ts), so
 * pages stay fast and prerendered; refreshed when a moderator publishes, and hourly
 * in case anything changed another way.
 *
 * Everyone who asks gets the same Pages, so never change them in place: copy first.
 */
export const getApp = cache(async (gameId: string): Promise<Page[]> => open(gameId, await (building() ? readForBuild : readApp)(gameId)));
