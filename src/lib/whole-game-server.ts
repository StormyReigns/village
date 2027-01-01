import 'server-only';
import { createHash } from 'node:crypto';
import type { Page } from '@/data/pages';
import { entriesIn, outlinePages, type GameOutline } from './whole-game';

const known = new WeakMap<Page[], string | null>();

/** Names exactly these entries: any change to one gives another. Worked out once for each copy of the game. */
export function entriesVersion(pages: Page[]): string | null {
  if (!known.has(pages)) {
    const entries = entriesIn(pages);
    known.set(pages, Object.keys(entries).length ? createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 16) : null);
  }
  return known.get(pages)!;
}

/** What a page that needs the whole game sends with it (src/components/useWholeGame.ts gets the rest). */
export const outlineOf = (pages: Page[]): GameOutline => ({ pages: outlinePages(pages), version: entriesVersion(pages) });
