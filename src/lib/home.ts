// The village square (the front page, src/app/page.tsx): what it shows from each game's app,
// picked here so it can be tested. Everything comes from the apps themselves, in the builders'
// own order: nothing here names a game's places, people or terms.

import type { Block, Entry, Page } from '../data/pages/types.ts';
import type { Game } from '../data/games.ts';
import { initials } from './initials.ts';
import { shadeHex } from './shades.ts';

/** How an entry's piece looks: its picture, else its group symbol, else its initials, in its Page's color. */
export interface PieceLook { image?: string; symbol?: string; initials: string; color: string }

/** An entry as the front page shows it: a piece with its name under it, opening the entry. */
export interface Peek extends PieceLook { key: string; name: string; href: string }

/** A Page of a game's app, as a shortcut on the game's tile. */
export interface PageLink { id: string; title: string; icon: string; color: string; count: number; href: string }

/** Gives an entry's group symbol, when its Block has one (src/components/app/symbols.ts). */
export type SymbolOf = (entry: Entry, block: Block) => string | undefined;

/** Entries a visitor may see on the front page: real entries (not a band's header card), no spoilers. */
export const shown = (block: Block) => block.entries.filter((e) => !e.header && !e.spoiler);

const hrefOf = (gameId: string, page: Page, block: Block, entry?: Entry) =>
  `/g/${gameId}/${page.id}/${entry ? entryParam(page, block, entry) : block.id}`;

/** The same short address as src/data/pages/links.ts, kept here so this file has no runtime imports from there. */
function entryParam(page: Page, block: Block, entry: Entry) {
  const clash = page.blocks.some((b) => b.id === entry.id || (b.id !== block.id && b.entries.some((e) => e.id === entry.id)));
  return clash ? `${block.id}.${entry.id}` : entry.id;
}

export function peekOf(game: Pick<Game, 'id' | 'shade'>, page: Page, block: Block, entry: Entry, symbolOf: SymbolOf): Peek {
  return {
    key: `${game.id}.${block.id}.${entry.id}`, name: entry.name, href: hrefOf(game.id, page, block, entry),
    image: entry.icon || undefined, symbol: entry.icon ? undefined : symbolOf(entry, block),
    initials: initials(entry.name), color: shadeHex(page.tint, game.shade),
  };
}

/** Pictures first, then the builders' order. */
const picturesFirst = (list: Entry[]) => [...list.filter((e) => e.icon), ...list.filter((e) => !e.icon)];

/**
 * A game's app in a glance: one entry from each Page in turn (its first Block with entries,
 * pictures first), so the row shows the app's range in its Pages' colors. Then more from the
 * same Pages if there are few.
 */
export function peeksOf(game: Pick<Game, 'id' | 'shade'>, pages: Page[], symbolOf: SymbolOf, max = 5): Peek[] {
  const lanes = pages.map((page) => {
    const block = page.blocks.find((b) => shown(b).length);
    return block ? picturesFirst(shown(block)).map((e) => peekOf(game, page, block, e, symbolOf)) : [];
  }).filter((l) => l.length);
  const out: Peek[] = [];
  for (let round = 0; out.length < max && lanes.some((l) => l[round]); round++) {
    for (const lane of lanes) if (lane[round] && out.length < max) out.push(lane[round]);
  }
  return out;
}

/**
 * What a game's gem shows (docs/home.md, "Pick your game"): its entries' pictures, from every Block, one from each Page
 * in turn so the mix shows the app's range. Only real pictures: a game with none shows a sparkle instead (Matt,
 * 2026-12-14; letters like "BP" inside a gem read as placeholders).
 */
export function gemPeeksOf(game: Pick<Game, 'id' | 'shade'>, pages: Page[], symbolOf: SymbolOf, max = 16): Peek[] {
  const lanes = pages.map((page) => page.blocks.flatMap((block) =>
    shown(block).filter((e) => e.icon).map((e) => peekOf(game, page, block, e, symbolOf)))).filter((l) => l.length);
  const out: Peek[] = [];
  for (let round = 0; out.length < max && lanes.some((l) => l[round]); round++) {
    for (const lane of lanes) if (lane[round] && out.length < max) out.push(lane[round]);
  }
  return out;
}

/** How many entries a Page holds across its Blocks: the one count the front page shows for a Page, on the game cards
 *  and the Block cards alike (it once showed Items as 372 on one and 224, its first Block, on the other). */
export const pageCount = (page: Page) => page.blocks.reduce((n, b) => n + shown(b).length, 0);

/** The game's Pages in the builders' order, each with how many entries it holds. */
export function pageLinksOf(game: Pick<Game, 'id' | 'shade'>, pages: Page[]): PageLink[] {
  return pages.map((p) => ({
    id: p.id, title: p.title, icon: p.icon, color: shadeHex(p.tint, game.shade),
    count: pageCount(p), href: `/g/${game.id}/${p.id}`,
  }));
}

/** What a game's gem says live, under it (Build 20): its entries, and its updates waiting for players to check. */
export interface GameLive { entries: number; waiting: number }

/** A game's entries a visitor may see, across its app. */
export const entryCount = (pages: Page[]) => pages.reduce((n, p) => n + pageCount(p), 0);

/** The strip under a gem: what it's played on and its kind ("Switch 2 · Tactics RPG"), then what's live in it
 *  ("372 entries · 3 updates waiting"). A platform drops its maker's name where the name alone says it. */
export function gemLines(game: Pick<Game, 'platform' | 'genre'>, live: GameLive): [string, string] {
  const platform = (game.platform ?? '').replace(/^Nintendo (?=Switch)/, '').trim();
  const what = [platform, game.genre].filter(Boolean).join(' · ');
  const n = (k: number, one: string, many: string) => `${k.toLocaleString('en-US')} ${k === 1 ? one : many}`;
  const now = [live.entries ? n(live.entries, 'entry', 'entries') : 'Being built', live.waiting ? `${n(live.waiting, 'update', 'updates')} waiting` : ''].filter(Boolean).join(' · ');
  return [what, now];
}
