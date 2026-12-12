// The village square (the front page, src/app/page.tsx): what it shows from each game's app,
// picked here so it can be tested. Everything comes from the apps themselves, in the builders'
// own order: nothing here names a game's places, people or terms.

import type { Block, BlockType, Entry, Page } from '../data/pages/types.ts';
import type { Game } from '../data/games.ts';
import { BLOCK_TYPES } from './block-types.ts';
import { initials } from './initials.ts';
import { shadeHex, shadeTint } from './shades.ts';

/** How an entry's piece looks: its picture, else its group symbol, else its initials, in its Page's color. */
export interface PieceLook { image?: string; symbol?: string; initials: string; color: string }

/** An entry as the front page shows it: a piece with its name under it, opening the entry. */
export interface Peek extends PieceLook { key: string; name: string; href: string }

/** A Page of a game's app, as a shortcut on the game's tile. */
export interface PageLink { id: string; title: string; icon: string; color: string; count: number; href: string }

/** One kind of Block, shown by the player's question it answers and a real Block of that kind. */
export interface Showcase {
  type: BlockType; name: string; question: string; icon: string;
  game: string; where: string; count: number; color: string; tint: string; href: string; pieces: Peek[];
}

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

/** The game's Pages in the builders' order, each with how many entries it holds. */
export function pageLinksOf(game: Pick<Game, 'id' | 'shade'>, pages: Page[]): PageLink[] {
  return pages.map((p) => ({
    id: p.id, title: p.title, icon: p.icon, color: shadeHex(p.tint, game.shade),
    count: p.blocks.reduce((n, b) => n + shown(b).length, 0), href: `/g/${game.id}/${p.id}`,
  }));
}

/** The Block whose entries a Tier list ranks or a Planner picks from, else the Block itself. */
function sourceOf(pages: Page[], page: Page, block: Block): { page: Page; block: Block } {
  const id = block.tierSetup?.ranks ?? block.planSetup?.roster;
  if (!id) return { page, block };
  for (const p of pages) for (const b of p.blocks) if (b.id === id) return { page: p, block: b };
  return { page, block };
}

/**
 * One real Block for each kind a Builder can add, in the Workshop's order: the fullest one
 * across the games (games in the order given, so ties go to the more popular). Kinds no game
 * has yet are left out.
 */
export function showcaseOf(apps: { game: Pick<Game, 'id' | 'shortTitle' | 'shade'>; pages: Page[] }[], symbolOf: SymbolOf): Showcase[] {
  const out: Showcase[] = [];
  for (const kind of BLOCK_TYPES) {
    let best: { game: Pick<Game, 'id' | 'shortTitle' | 'shade'>; pages: Page[]; page: Page; block: Block; count: number } | null = null;
    for (const { game, pages } of apps) {
      for (const page of pages) for (const block of page.blocks) {
        if (block.type !== kind.type) continue;
        const src = sourceOf(pages, page, block);
        const count = shown(src.block).length;
        if (!best || count > best.count) best = { game, pages, page, block, count };
      }
    }
    if (!best) continue;
    const { game, pages, page, block } = best;
    const src = sourceOf(pages, page, block);
    out.push({
      type: kind.type, name: kind.name, question: kind.question, icon: block.icon || kind.icon,
      game: game.shortTitle, where: page.title === block.title ? page.title : `${page.title} · ${block.title}`,
      // A Tier list or Planner holds no entries of its own: what it ranks or plans from isn't its count.
      count: src.block === block ? best.count : 0,
      color: shadeHex(page.tint, game.shade), tint: shadeTint(page.tint, game.shade), href: hrefOf(game.id, page, block),
      pieces: picturesFirst(shown(src.block)).slice(0, 3).map((e) => peekOf(game, src.page, src.block, e, symbolOf)),
    });
  }
  return out;
}

/**
 * A few names to try in the front page's search, one from each game (its first Characters
 * Block, pictures first), so a visitor sees the search reaches inside the games.
 */
export function examplesOf(apps: { pages: Page[] }[], max = 3): string[] {
  const out: string[] = [];
  for (const { pages } of apps) {
    const blocks = pages.flatMap((p) => p.blocks);
    const block = blocks.find((b) => b.type === 'characters' && shown(b).length) ?? blocks.find((b) => shown(b).length);
    const pick = block && picturesFirst(shown(block))[0];
    if (pick && !out.includes(pick.name)) out.push(pick.name);
  }
  // Fewer games than names: a guide's title, since "how do I…" is the other way players search.
  for (const { pages } of apps) {
    for (const b of pages.flatMap((p) => p.blocks)) {
      const g = b.type === 'guide' ? shown(b)[0] : undefined;
      if (g && out.length < max && !out.includes(g.name)) { out.push(g.name); break; }
    }
  }
  return out.slice(0, max);
}
