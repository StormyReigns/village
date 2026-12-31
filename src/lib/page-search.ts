import type { Block, Page, Route } from '@/data/pages';
import { SEARCH_FROM, entryParts, entryText, onRoute, type Hit } from './app-search.ts';
import { hasNumber, isRecipes, numberAsked, recipeOf, recipeParts, sidesOf, thingsLine } from './recipes.ts';
import type { BlockLinks } from './entry-links.ts';
import { closest, rank, searchWords, words, type Searchable } from './search.ts';
import { plainTextRefs } from './text-refs.ts';

// Page search (Build 63, docs/app-design.md, "Page search"): one box on top of every Page, with a scope beside it: this Page, one of
// its Blocks, or the whole game. What's found comes grouped by Block, each with its count, and each entry says which field matched.
// The same rules as the search across the app (app-search.ts): every route is searched and an entry from another route says so; a
// spoiler is counted, never named, unless the player has spoilers showing.

/** Where a search looks: the Page you're on, one of its Blocks ("block:<id>"), or every Page of the game. */
export type Scope = 'page' | 'game' | `block:${string}`;
export const blockScope = (id: string): Scope => `block:${id}`;

/** One Block's finds, best first. `count` is all of them. */
export interface FoundGroup { p: Page; b: Block; count: number; hits: Hit[] }
export interface PageFound {
  groups: FoundGroup[]; total: number;
  /** Names like what was typed, when nothing was found. */
  near: Hit[];
  /** Hidden spoilers that match: counted, never named. */
  spoilers: number;
}

/** What a scope looks through: this Page's entries, one Block's, or everything given. A Block's header cards aren't entries. */
export function hitsIn(pages: Page[], scope: Scope, pageId?: string): Hit[] {
  const block = scope.startsWith('block:') ? scope.slice(6) : null;
  return pages.filter((p) => scope === 'game' || p.id === pageId)
    .flatMap((p) => p.blocks.filter((b) => !block || b.id === block).flatMap((b) => b.entries.filter((e) => !e.header).map((e) => ({ p, b, e }))));
}

/**
 * What a search finds, grouped by Block: the Block with the best find first, and inside each your route's entries before the
 * rest. `open`: the player has spoilers showing, so they're found like anything else. Null until there's enough to search for.
 */
export function findGroups(all: Hit[], query: string, route: Route | 'all', open = false): PageFound | null {
  const seen = open ? all : all.filter((h) => !h.e.spoiler);
  // A number finds the recipe that has it, first, however short it is.
  const n = numberAsked(query), numbered = n === null ? [] : seen.filter((h) => isRecipes(h.b) && hasNumber(h.e, recipeParts(h.b).number, n));
  const short = query.trim().length < SEARCH_FROM;
  if (short && !numbered.length) return null;
  const view = (h: Hit) => textOf(h, open);
  const ranked = [...numbered, ...(short ? [] : rank(seen, query, view).filter((h) => !numbered.includes(h)))], mine = (h: Hit) => onRoute(h.e, route);
  const groups = new Map<string, FoundGroup>();
  for (const h of [...ranked.filter(mine), ...ranked.filter((h) => !mine(h))]) {
    const key = `${h.p.id}/${h.b.id}`, g = groups.get(key) ?? { p: h.p, b: h.b, count: 0, hits: [] };
    g.count++;
    g.hits.push(h);
    groups.set(key, g);
  }
  return {
    groups: [...groups.values()], total: ranked.length,
    near: ranked.length ? [] : closest(seen, query, view),
    spoilers: open || short ? 0 : rank(all.filter((h) => h.e.spoiler), query, view).length,
  };
}

/** An entry's words, read once and kept for as long as the entry is (a search asks for them again on every pause). */
const texts = [new WeakMap<Hit['e'], Searchable>(), new WeakMap<Hit['e'], Searchable>()];
function textOf(h: Hit, open: boolean): Searchable {
  const kept = texts[open ? 1 : 0];
  let t = kept.get(h.e);
  if (!t) kept.set(h.e, (t = entryText(h.e, h.b, open)));
  return t;
}

/** What a recipe's find says without being opened: its number, what it needs, and what it gives. Null for anything else. */
export function recipeLine(h: Hit, links: BlockLinks, route: Route | 'all'): { number: string; needs: string; gives: string } | null {
  if (!isRecipes(h.b)) return null;
  const r = recipeOf(h.e, h.b, recipeParts(h.b, sidesOf(h.b, links)), links, route);
  return { number: r.number, needs: thingsLine(r.needs, 4), gives: thingsLine(r.gives) };
}

/** The field that matched, and the words around the match: "Recruit: …talk to her in the **harbor**…". */
export interface Match { label: string; before: string; hit: string; after: string }

// Few words before it: on a phone the line has room for about forty letters, and the match should be among them.
const AROUND = { before: 16, after: 56 };

/**
 * Which of an entry's fields the search matched, for the line under its name. Null when its name says it all (or only a
 * typo-close name matched): then there's nothing to add. The field with the most of the words typed wins.
 */
export function matchOf(h: Hit, query: string, open = false): Match | null {
  const q = searchWords(query);
  if (!q.length) return null;
  const name = words(h.e.name);
  if (q.every((w) => name.some((n) => n.startsWith(w)))) return null;
  let best: { label: string; text: string; word: string; n: number } | null = null;
  for (const part of entryParts(h.e, h.b, open)) {
    if (!part.text) continue;
    const text = plainTextRefs(part.text), hay = words(text).join(' ');
    const got = q.filter((w) => hay.includes(w));
    // The longest word typed is the one worth pointing at.
    if (got.length && (!best || got.length > best.n)) best = { label: part.label, text, word: [...got].sort((a, b) => b.length - a.length)[0], n: got.length };
  }
  if (!best) return null;
  const flat = best.text.replace(/\s+/g, ' ').trim();
  // Found again in the words as written (accents and apostrophes may differ: then the start of the field shows).
  const at = flat.toLowerCase().indexOf(best.word);
  if (at < 0) return { label: best.label, before: '', hit: '', after: cut(flat, AROUND.before + AROUND.after) };
  // The whole word around the match, so "harb" lights up "harbor".
  const end = at + best.word.length + (/^[\p{L}\p{N}]*/u.exec(flat.slice(at + best.word.length))?.[0].length ?? 0);
  const from = Math.max(0, at - AROUND.before), lead = from > 0 ? flat.slice(from, at).replace(/^\S*\s/, '') : flat.slice(0, at);
  return { label: best.label, before: (from > 0 ? '…' : '') + lead, hit: flat.slice(at, end), after: cut(flat.slice(end), AROUND.after) };
}

const cut = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max).replace(/\s\S*$/, '') + '…');
