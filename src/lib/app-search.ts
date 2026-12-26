import type { Block, Entry, Page, Route } from '@/data/pages';
import { closest, rank, type Searchable } from './search.ts';

// Search across every Page of a game's app (docs/app-design.md: search always finds everything): what's found and in which
// order. The game's home and the Home button's search sheet both show it (src/components/app/Found.tsx).

/** Does this entry show for the player's route? Entries without routes show everywhere. */
export function onRoute(e: Pick<Entry, 'routes'>, route: Route | 'all') {
  return route === 'all' || !e.routes?.length || e.routes.includes(route);
}

/** An entry as search sees it: its name, and all its other words (see search.ts). */
export function entryText(e: Entry): Searchable {
  const text = [
    e.description, ...e.sections.map((s) => `${s.label} ${s.text}`), ...Object.values(e.categories),
    ...Object.values(e.perRoute ?? {}).flat().map((s) => s.text),
  ].join(' ');
  return { name: e.name, text };
}

/** One entry with where it is. */
export interface Hit { p: Page; b: Block; e: Entry }
export const allHits = (pages: Page[]): Hit[] => pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.map((e) => ({ p, b, e }))));

/** How many a list shows. */
const SHOWN = 12;
/** Fewer letters than this isn't a search yet. */
export const SEARCH_FROM = 2;

/**
 * What a search finds: your route's entries first, then the rest, each in search order. `cut` is what's on other routes and
 * past the end of the list (it says so), `near` names like what was typed when nothing was found, and `spoilers` how many
 * hidden ones match: counted, never named.
 */
export function findIn(all: Hit[], query: string, route: Route | 'all') {
  if (query.trim().length < SEARCH_FROM) return null;
  const view = (h: Hit) => entryText(h.e), open = all.filter((h) => !h.e.spoiler);
  const ranked = rank(open, query, view), mine = (h: Hit) => onRoute(h.e, route);
  const inOrder = [...ranked.filter(mine), ...ranked.filter((h) => !mine(h))];
  return {
    hits: inOrder.slice(0, SHOWN),
    cut: route === 'all' ? [] : inOrder.slice(SHOWN).filter((h) => !mine(h)).map((h) => h.e),
    near: inOrder.length ? [] : closest(open, query, view),
    spoilers: rank(all.filter((h) => h.e.spoiler), query, view).length,
  };
}

/** Opens on its Page rather than as a card over the one you're on: a guide, or a moment on a timeline. */
export const opensInPage = (b: Pick<Block, 'type'>) => b.type === 'guide' || b.type === 'timeline';
export const hitHref = (gameId: string, { p, b, e }: Hit) => `/g/${gameId}/${p.id}${opensInPage(b) ? `#${b.id}-${e.id}` : `?e=${b.id}.${e.id}`}`;

/** "Search units, items, world…": this game's own Pages, never another game's words. */
export function searchHint(pages: { title: string; short: string }[]) {
  const names = pages.slice(0, 3).map((p) => (p.short || p.title).toLowerCase());
  return names.length ? `Search ${names.join(', ')}…` : 'Search the app…';
}

/** A game's Pages with only what search needs, for the Home button's sheet (/api/find): each entry's words in one piece. */
export function leanPages(pages: Page[]): Page[] {
  return pages.map((p) => ({
    id: p.id, title: p.title, short: p.short, icon: p.icon, tint: p.tint, blurb: '',
    blocks: p.blocks.filter((b) => b.entries.length).map((b) => ({
      id: b.id, type: b.type, title: b.title, icon: b.icon, symbols: b.symbols, filters: b.filters,
      entries: b.entries.map((e) => ({
        id: e.id, name: e.name, icon: e.icon, iconFrame: e.iconFrame, categories: e.categories, routes: e.routes, spoiler: e.spoiler,
        description: entryText({ ...e, categories: {} }).text.trim() || undefined, sections: [],
      })),
    })),
  }));
}
