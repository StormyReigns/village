import type { Block, Entry, Page, Tint } from '../data/pages/types.ts';
import { classKin, type Kin } from './class-fit.ts';
import { blockLinks, withLinkMentions, type BlockLinks } from './entry-links.ts';
import { mapMentions, resolveItem, sharePath, type Mention } from '../data/pages/links.ts';

/** An entry from another Page, with what its pop-up needs to show it as it shows there (src/components/app/Peek.tsx). */
export interface Peeked {
  page: { id: string; title: string; tint: Tint };
  block: Block;
  entry: Entry;
  sharePath: string;
  /** Its Block's links and other sides (only that Block's, to keep the answer small). */
  links: BlockLinks;
  kin: Kin[];
  /** A map place: what else mentions it. */
  here?: Mention[];
}

/** What's worked out once per Page (the slow part, a pass over every Page), kept per app data. */
interface PageExtras { all: BlockLinks; kin: Kin[]; mentions?: Record<string, Mention[]> }
const kept = new WeakMap<Page[], Map<string, PageExtras>>();

function extrasOf(gameId: string, pages: Page[], page: Page): PageExtras {
  let m = kept.get(pages);
  if (!m) kept.set(pages, (m = new Map()));
  let x = m.get(page.id);
  if (!x) {
    const all = blockLinks(pages, page, (p, b, e) => sharePath(gameId, p, b, e));
    const maps = page.blocks.some((b) => b.look === 'map');
    x = { all, kin: classKin(gameId, pages, page), ...(maps ? { mentions: withLinkMentions(mapMentions(gameId, pages, page), all, page) } : {}) };
    m.set(page.id, x);
  }
  return x;
}

/** Works out a Page's links ahead of time, so its entries' pop-ups open at once (Just built, as it comes into view). */
export function warmPeek(gameId: string, pages: Page[], pageId: string) {
  const page = pages.find((p) => p.id === pageId);
  if (page) extrasOf(gameId, pages, page);
}

/**
 * One entry anywhere in a game, with what its pop-up needs, from the game's app data. The server uses it for a
 * link to another Page (peek-action.ts); a screen that already has every Page (the game's home) uses it directly,
 * with no trip to the server. Null for anything that isn't an entry.
 */
export function peekOf(gameId: string, pages: Page[], pageId: string, item: string): Peeked | null {
  const page = pages.find((p) => p.id === pageId);
  const hit = page ? resolveItem(page, item) : null;
  if (!page || !hit?.entry) return null;
  const { all, kin, mentions } = extrasOf(gameId, pages, page);
  const id = hit.block.id;
  const targetIds = new Set((hit.block.fields ?? []).flatMap((f) => [f.to, f.shows?.block]).filter(Boolean) as string[]);
  const links: BlockLinks = {
    targets: Object.fromEntries(Object.entries(all.targets).filter(([k]) => targetIds.has(k) || k === id)),
    incoming: { [id]: all.incoming[id] ?? [] },
    ...(all.tagged ? { tagged: Object.fromEntries(Object.entries(all.tagged).filter(([k]) => k.startsWith(`${id}.`))) } : {}),
  };
  const here = hit.block.look === 'map' ? mentions?.[hit.entry.name.toLowerCase()] ?? [] : undefined;
  return {
    page: { id: page.id, title: page.title, tint: page.tint },
    block: hit.block,
    entry: hit.entry,
    sharePath: sharePath(gameId, page, hit.block, hit.entry),
    links,
    kin: kin.filter((k) => k.forBlock === id),
    ...(here ? { here } : {}),
  };
}
