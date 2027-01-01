import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import type { Page } from '@/data/pages';
import { readApp, readPages } from './app-read';
import { building } from './building';
import { appTag } from './cache-tags';
import { opener } from './pack';

/**
 * A build draws over a thousand pages from the same few games: each of its workers keeps what it read. A page it made is good for a day,
 * or till something's published (the tag in readApp): left unsaid that's Next's 15 minutes, and the first time a page is drawn again after
 * a deploy it's saved whole, changed or not (docs/database-use.md, "Pages Vercel saves").
 */
async function readForBuild(gameId: string): Promise<string> {
  'use cache';
  cacheLife('days');
  return readApp(gameId);
}

/** The way it was before the shared copy: this server's own, asked of the database itself. */
async function readHere(gameId: string): Promise<Page[]> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  return readPages(gameId);
}

const open = opener<Page[]>();

/** The shared copy, or this server's own when that can't be had or opened: a cache in trouble must never take a game down. */
async function pagesOf(gameId: string): Promise<Page[]> {
  try {
    return open(gameId, await (building() ? readForBuild : readApp)(gameId));
  } catch (e) {
    unstable_rethrow(e);
    console.warn(`The shared copy of ${gameId} couldn't be used, so this server reads its own:`, e);
    return readHere(gameId);
  }
}

/**
 * A game's app: its Pages, their Blocks, and each entry's Stable revision. Kept (app-read.ts), so
 * pages stay fast and prerendered; refreshed when a moderator publishes, and hourly
 * in case anything changed another way.
 *
 * Everyone who asks gets the same Pages, so never change them in place: copy first.
 */
export const getApp = cache(pagesOf);
