// The front page's search, for games (docs/home.md; Matt, 2026-12-12: "finding the game you're after should be the
// easiest thing in the world"). Players call games by short names ("oot", "fe", "zelda"), so a game is found by its
// title, short title, aliases, each part of its title ("Fire Emblem", "Fortune's Weave") and their initials, and a
// game that matches comes before everything inside the games. Short searches only show entries whose name starts
// with what was typed, so "oot" isn't Hover Boots and Iron Boots.

import type { Game } from '../data/games.ts';
import { oneOff, words } from './search.ts';

/** Joining words that don't count on their own ("of" alone shouldn't find Ocarina of Time). */
const SMALL = new Set(['the', 'of', 'a', 'an', 'and', 'or', 'to', 'in', 'on']);

const norm = (s: string) => words(s).join(' ');

/** First letters of each word, and again without a leading "the" ("tloz" and "loz"). Two letters at least. */
function initialsOf(name: string): string[] {
  const w = words(name);
  const all = w.map((x) => x[0]).join('');
  const out = [all];
  if (w[0] === 'the' && w.length > 2) out.push(all.slice(1));
  return out.filter((x) => x.length >= 2);
}

/** Every name a game goes by, lowercase words joined by spaces, and the initials that count as an exact match. */
export function namesOf(game: Pick<Game, 'title' | 'shortTitle' | 'aliases'>): { names: string[]; initials: string[] } {
  // "Fire Emblem: Fortune's Weave" is also "Fire Emblem" and "Fortune's Weave".
  const parts = game.title.split(/\s*[:–—]\s*|\s+-\s+/).filter(Boolean);
  const full = [game.title, game.shortTitle, ...parts];
  const names = [...new Set([...full, ...(game.aliases ?? [])].map(norm).filter(Boolean))];
  const initials = [...new Set(full.flatMap(initialsOf))].filter((i) => !names.includes(i));
  return { names, initials };
}

/**
 * How well a search names a game: 3 when it is one of its names, aliases or initials ("oot", "fire emblem"), 2 when
 * one of them starts with it ("ocar", "zel"), 1 when every word typed starts a word of one of them ("weave",
 * "legend zelda"), 0 when it doesn't name the game.
 */
export function gameFit(game: Pick<Game, 'title' | 'shortTitle' | 'aliases'>, query: string): number {
  const q = norm(query);
  if (!q) return 0;
  const { names, initials } = namesOf(game);
  if (names.includes(q) || initials.includes(q)) return 3;
  if (names.some((n) => n.startsWith(q))) return 2;
  const typed = q.split(' ');
  const meant = typed.filter((w) => !SMALL.has(w));
  if (!meant.length) return 0;
  return names.some((n) => { const nw = n.split(' '); return meant.every((w) => nw.some((x) => x.startsWith(w))); }) ? 1 : 0;
}

/** The games a search names, best fit first, then the more popular. */
export function matchGames<G extends Pick<Game, 'title' | 'shortTitle' | 'aliases' | 'popularity'>>(games: G[], query: string): G[] {
  return games.map((g) => ({ g, fit: gameFit(g, query) })).filter((x) => x.fit > 0)
    .sort((a, b) => b.fit - a.fit || a.g.popularity - b.g.popularity).map((x) => x.g);
}

/**
 * Games only, for the home's "Find your game": the games a search names, or, when it names none, the ones it misspells
 * ("ocarnia of time"). Every word typed has to be in the game's names, so "Fire Bow", an item, isn't Fire Emblem. Only
 * words of 5 letters or more may be one letter off: shorter ones are too often another word.
 */
export function findGames<G extends Pick<Game, 'title' | 'shortTitle' | 'aliases' | 'popularity'>>(games: G[], query: string): G[] {
  const named = matchGames(games, query);
  const typed = words(query).filter((w) => !SMALL.has(w));
  if (named.length || !typed.length) return named;
  return games.filter((g) => {
    const { names, initials } = namesOf(g);
    const known = [...names.flatMap((n) => n.split(' ')), ...initials];
    return typed.every((w) => known.some((k) => k.startsWith(w) || (w.length >= 5 && oneOff(k, w))));
  }).sort((a, b) => a.popularity - b.popularity);
}

/** A short search: 3 letters or fewer, not counting spaces. */
export const isShort = (query: string) => query.replace(/\s+/g, '').length <= 3;

/** Does a name start with the search, or have a word that does? For short searches, where anything looser crowds
 *  the results with near-misses. */
export function nameStartsWith(name: string, query: string): boolean {
  const q = norm(query);
  if (!q) return false;
  const n = norm(name);
  return n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q));
}
