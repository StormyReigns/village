// Something a chat can point at: an entry, a Block, an update, a player's map or sheet (docs/forums.md, "Links are live cards"). What one is,
// however it was read: by a browser (src/components/forum/linked.ts), or by the site for everyone signed out (src/lib/front-answer.ts).
import type { Block, Entry, Page } from '../data/pages/types.ts';
import { resolveItem } from '../data/pages/links.ts';
import { blockHref, draftHref, entryHref, stepHref } from './chat-target.ts';
import { findSpot, spotName, spotWords, walkthroughOf } from './guides.ts';
import type { VillagePath } from './links.ts';
import { mapTitle, pinCount, sharedMapPath, type SharedAnswer } from './my-map.ts';
import { readSheet, rowCount, sharedSheetPath, type SharedAnswer as SheetAnswer } from './player-sheets.ts';
import { splitStep } from './text-refs.ts';
import { blockThread, entryThread, type ThreadKey } from './threads.ts';

/** Something with a chat of its own. */
export interface Thing {
  kind: 'entry' | 'block' | 'draft' | 'map' | 'sheet';
  game: string;
  /** Its one chat. */
  key: ThreadKey;
  title: string;
  /** Where it is in its game: its Page and Block. An update for something not there yet has neither. */
  page: Page | null;
  block: Block | null;
  entry: Entry | null;
  draftId: string | null;
  /** The thing itself, in the app (an update: in the Workshop). */
  href: string;
  /** What a card says under its name, when it's neither an entry nor a Block (a player's map or sheet). */
  note?: string;
  /** A walkthrough's step: what it says, shown after its name on a card. */
  line?: string;
}
/** What to look up: a chat's key, or an address in the app. */
export type ThingRef = { game: string; key: ThreadKey } | VillagePath;
export const refKey = (r: ThingRef) => ('key' in r ? `${r.game}|${r.key}` : `${r.game}/${r.page}/${r.hash ? '#' : ''}${r.item}${r.step ? `~${r.step}` : ''}`);

type At = { page: Page; block: Block };
const nowhere = { page: null, block: null, entry: null, draftId: null };

export const entryThing = (game: string, { page, block, entry }: At & { entry: Entry }): Thing => ({
  kind: 'entry', game, key: entryThread(block.id, entry), title: entry.name, page, block, entry, draftId: null,
  href: entryHref(game, { page: page.id, block: block.id, slug: entry.id, type: block.type }),
});
export const blockOf = (game: string, { page, block }: At): Thing => ({
  kind: 'block', game, key: blockThread(block.id), title: block.title, page, block, entry: null, draftId: null, href: blockHref(game, { page: page.id, block: block.id }),
});
export const draftThing = (game: string, key: ThreadKey, d: { id: string; title: string }, at: { page: Page | null; block: Block | null } | null): Thing => ({
  kind: 'draft', game, key, title: d.title, page: at?.page ?? null, block: at?.block ?? null, entry: null, draftId: d.id, href: draftHref(game, d.id),
});
export const mapThing = (game: string, key: ThreadKey, m: SharedAnswer | null): Thing | null => (m && m.game === game ? {
  kind: 'map', game, key, title: mapTitle(m.maker), ...nowhere, href: sharedMapPath(game, m.id), note: `Map · ${pinCount(Array.isArray(m.pins) ? m.pins.length : 0)}`,
} : null);
export const sheetThing = (game: string, key: ThreadKey, s: SheetAnswer | null): Thing | null => (s && s.game === game ? {
  kind: 'sheet', game, key, title: s.title, ...nowhere, href: sharedSheetPath(game, s.id), note: `${s.maker}’s sheet · ${rowCount(readSheet(s.title, s.sheet).rows.length)}`,
} : null);

/** A place in a walkthrough, as it's called and numbered now. One that was taken out since is its guide. */
export function atStep(t: Thing | null, step: string | undefined): Thing | null {
  const sections = t?.entry && t.block?.type === 'guide' && step ? walkthroughOf(t.entry) : null;
  if (!t?.entry || !t.page || !t.block || !sections) return t;
  const spot = findSpot(sections, step!), place = { page: t.page.id, block: t.block.id, slug: t.entry.id, type: t.block.type };
  if (!spot) return { ...t, note: 'That step was taken out', href: `/g/${t.game}/${t.page.id}?e=${t.block.id}.${t.entry.id}` };
  return { ...t, title: spotName({ name: spot.name || t.entry.name, n: spot.n }), note: t.entry.name, line: spotWords(spot), href: stepHref(t.game, place, step!) };
}

/** The entry or Block this is, among a game's Pages with all their entries; null: gone. Undefined: not something its Pages hold
 *  (an update, a player's map or sheet), or not a thing of ours at all. */
export function thingIn(pages: Page[], r: ThingRef): Thing | null | undefined {
  const find = (ok: (e: Entry, b: Block, p: Page) => boolean): Thing | null => {
    for (const page of pages) for (const block of page.blocks) { const entry = block.entries.find((e) => ok(e, block, page)); if (entry) return entryThing(r.game, { page, block, entry }); }
    return null;
  };
  const block = (id: string, on?: string): Thing | null => {
    const page = pages.find((p) => (!on || p.id === on) && p.blocks.some((b) => b.id === id));
    return page ? blockOf(r.game, { page, block: page.blocks.find((b) => b.id === id)! }) : null;
  };
  const named = (b: string, slug: string) => find((e, x) => x.id === b && e.id === slug);
  if ('key' in r) {
    const { key, step } = splitStep(r.key), cut = key.indexOf(':'), kind = key.slice(0, cut), id = key.slice(cut + 1);
    if (kind === 'block') return block(id);
    if (kind === 'card') return atStep(find((e) => e.ref?.card === id), step);
    if (kind === 'entry') { const [b, slug] = id.split('.'); return atStep(named(b, slug), step); }
    return undefined;
  }
  const { item, step } = r;
  if (item.includes('.')) { const [b, slug] = item.split('.'); return atStep(named(b, slug), step); }
  const here = block(item, r.page);
  if (here) return here;
  if (r.hash) {
    for (const b of pages.flatMap((p) => p.blocks)) { const t = item.startsWith(`${b.id}-`) ? named(b.id, item.slice(b.id.length + 1)) : null; if (t) return t; }
    return undefined;
  }
  const page = pages.find((p) => p.id === r.page), hit = page && resolveItem(page, encodeURIComponent(item));
  const there = hit?.entry ? entryThing(r.game, { page: page!, block: hit.block, entry: hit.entry }) : find((e) => e.id === item);
  return there ? atStep(there, step) : block(item);
}

/** Only what its card and name draw: an entry without what its own card says, its Block and Page without what's in them. */
export function slimThing(t: Thing): Thing {
  return {
    ...t,
    page: t.page && { id: t.page.id, title: t.page.title, short: t.page.short, icon: t.page.icon, tint: t.page.tint, blurb: '', blocks: [] },
    block: t.block && ({ id: t.block.id, type: t.block.type, title: t.block.title, icon: t.block.icon, symbols: t.block.symbols, filters: t.block.filters, entries: [] } as unknown as Block),
    entry: t.entry && ({ id: t.entry.id, name: t.entry.name, icon: t.entry.icon, iconFrame: t.entry.iconFrame, categories: t.entry.categories, spoiler: t.entry.spoiler, sections: [] } as unknown as Entry),
  };
}
