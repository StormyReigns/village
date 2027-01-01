// Is there anything at this address under /g/? Asked before a page is sent, so a made-up one can answer a true 404 (src/proxy.ts): once a
// page's frame is on its way, its 200 is too (node_modules/next/dist/docs/app/api-reference/file-conventions/loading.md, "Status codes").

import type { Page } from '../data/pages/types';
import { findItem, movedPagePath } from '../data/pages/links.ts';

/** What a game has beside its Pages, and what's under each. */
const SCREENS: Record<string, string[]> = { credits: [], forum: ['chat'], forums: [], workshop: [] };
/** What players share, by an id only its own page can look up. */
const SHARED = ['my-map', 'plans', 'sheets', 'tiers'];

/** Everything that opens, or sends you on to where it is now, is there. When in doubt it is: a real page must never be called missing. */
export function isThere(pages: Page[], moved: Record<string, string> | undefined, page?: string, item?: string): boolean {
  if (!page || (item ?? page).startsWith('opengraph-image')) return true;
  if (Object.hasOwn(SCREENS, page)) return !item || SCREENS[page].includes(item);
  if (item && SHARED.includes(page)) return true;
  // No Pages: a game with none yet, or one that couldn't be read.
  if (!pages.length) return true;
  if (!item) return pages.some((p) => p.id === page) || movedPagePath('', pages, moved, page, {}) !== null;
  return findItem(pages, encodeURIComponent(item)) !== null;
}
