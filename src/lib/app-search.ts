import { entryHref } from './chat-target.ts';
import type { Block, Entry, Page, Route, Section } from '@/data/pages';
import { DESCRIPTION, fieldsOf } from './fields.ts';
import { isWalkthrough, parseSteps, parseWalkthrough, parseWriteup } from './guides.ts';
import { plainTextRefs } from './text-refs.ts';
import { closest, rank, type Searchable } from './search.ts';

// Search across every Page of a game's app (docs/app-design.md: search always finds everything): what's found and in which
// order. The game's home and the Home button's search sheet both show it (src/components/app/Found.tsx).

/** Does this entry show for the player's route? Entries without routes show everywhere. */
export function onRoute(e: Pick<Entry, 'routes'>, route: Route | 'all') {
  return route === 'all' || !e.routes?.length || e.routes.includes(route);
}

/**
 * An entry as search sees it: its name, and all its other words (see search.ts). What its card keeps covered is left out,
 * since finding someone by a covered word says what it is ("sage" listed everyone who turns out to be one): spoiler
 * fields, a guide's spoiler steps and a write-up's spoiler sections. `open`: the player asked to see spoilers.
 */
export function entryText(e: Entry, block: Pick<Block, 'fields' | 'type'>, open = false): Searchable {
  return { name: e.name, text: entryParts(e, block, open).map((p) => (p.lead ? `${p.lead} ${p.text}` : p.text)).join(' ') };
}

/** One part of an entry's words: `label` is the field's name as its card says it ('' for the description), `lead` a word searched with it. */
export interface EntryPart { label: string; text: string; lead?: string }

/** The same words field by field, so a search can say which field matched (src/lib/page-search.ts). */
export function entryParts(e: Entry, block: Pick<Block, 'fields' | 'type'>, open = false): EntryPart[] {
  const fields = new Map(fieldsOf(block).map((f) => [f.key, f]));
  const covered = (key: string) => !open && Boolean(fields.get(key)?.spoiler);
  const label = (key: string) => fields.get(key)?.label ?? key;
  const words = (s: Section) => {
    if (fields.get(s.label)?.kind === 'picture') return '';
    const kind = open ? undefined : fields.get(s.label)?.kind;
    if (kind === 'steps') return [...(isWalkthrough(s.text) ? parseWalkthrough(s.text).map((x) => x.heading) : []), ...parseSteps(s.text).filter((x) => !x.spoiler).map((x) => plainTextRefs(x.text))].join(' ');
    if (kind === 'writeup') return parseWriteup(s.text).filter((x) => !x.spoiler).map((x) => `${x.heading} ${plainTextRefs(x.text)}`).join(' ');
    return s.text;
  };
  return [
    { label: '', text: covered(DESCRIPTION) ? '' : e.description ?? '' },
    ...e.sections.filter((s) => !covered(s.label)).map((s) => ({ label: label(s.label), lead: s.label, text: words(s) })),
    ...Object.entries(e.categories).filter(([k]) => !covered(k)).map(([k, v]) => ({ label: label(k), text: v })),
    ...Object.values(e.perRoute ?? {}).flat().filter((s) => !covered(s.label)).map((s) => ({ label: label(s.label), text: words(s) })),
  ];
}
/** The same, for every entry of one Block. */
export const textIn = (block: Pick<Block, 'fields' | 'type'>, open = false) => (e: Entry) => entryText(e, block, open);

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
  const view = (h: Hit) => entryText(h.e, h.b), open = all.filter((h) => !h.e.spoiler);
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
export const hitHref = (gameId: string, { p, b, e }: Hit) => entryHref(gameId, { page: p.id, block: b.id, slug: e.id, type: b.type });

/** "Search units, items, world…": this game's own Pages, never another game's words. */
export function searchHint(pages: { title: string; short: string }[]) {
  const names = pages.slice(0, 3).map((p) => (p.short || p.title).toLowerCase());
  return names.length ? `Search ${names.join(', ')}…` : 'Search the app…';
}

/** An entry's tags without the covered ones: this copy has no fields to say which they are. */
const openTags = (b: Block, e: Entry) => Object.fromEntries(Object.entries(e.categories).filter(([k]) => !fieldsOf(b).find((f) => f.key === k)?.spoiler));

/** A game's Pages with only what search needs, for the Home button's sheet (/api/find): each entry's words in one piece. */
export function leanPages(pages: Page[]): Page[] {
  return pages.map((p) => ({
    id: p.id, title: p.title, short: p.short, icon: p.icon, tint: p.tint, blurb: '',
    blocks: p.blocks.filter((b) => b.entries.length).map((b) => ({
      id: b.id, type: b.type, title: b.title, icon: b.icon, symbols: b.symbols, filters: b.filters,
      entries: b.entries.map((e) => ({
        id: e.id, name: e.name, icon: e.icon, iconFrame: e.iconFrame, categories: openTags(b, e), routes: e.routes, spoiler: e.spoiler, header: e.header,
        description: entryText({ ...e, categories: {} }, b).text.trim() || undefined, sections: [],
      })),
    })),
  }));
}
