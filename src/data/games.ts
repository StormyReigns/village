// What a game is (names, dates, colors and routes), and the starter games. Games live in the database
// (src/lib/games-data.ts, docs/games.md): read them with getGames / findGame on the server, or useGames /
// useGame in the browser (src/components/GamesProvider.tsx). The list below is the fallback for anything a game's
// row doesn't have yet, and was copied into the database by 20261130000000_games_in_db.sql. Each game's app (its
// Pages, Blocks and entries) lives in the database too; see src/lib/app-data.ts.

import type { Route } from '@/data/content/types';
import { LIBRARY, type GameSymbol } from '../lib/symbol-library.ts';
import type { Shade } from '@/lib/shades';
import type { Skin } from '@/lib/skins';

/** 'building': started by a Builder, its Workshop open, not launched for players yet (docs/games.md). */
export type GameStatus = 'building' | 'prelaunch' | 'launch' | 'live';

export interface Game {
  id: string;
  title: string;
  shortTitle: string;
  platform: string;
  releaseDate: string;          // ISO date
  status: GameStatus;
  /** What's coming up for this game, shown on its tile. */
  next?: string;
  /** Hue for this game's accents, from the village palette. */
  hue: 'berry' | 'sky' | 'leaf' | 'sun';
  genre: string;
  /** Who made it, as one line: "Intelligent Systems, published by Nintendo" (src/lib/made-by.ts). Missing: it doesn't say. */
  madeBy?: string;
  /** How the genre shades the Page colors and corners (src/lib/shades.ts). Standard if unset. */
  shade?: Shade;
  /** The skin a visitor sees until they pick their own (src/lib/skins.ts, docs/skins.md). Clean if unset. */
  defaultSkin?: Skin;
  /** Each player can lay out their own map, beside the community's (docs/blocks/world.md, "My map"). */
  myMap?: boolean;
  /**
   * Cover picture in /public, e.g. '/games/fortunes-weave/cover.webp' (16:9, our own art).
   * Until there is one, the tile shows a colored placeholder.
   */
  cover?: string;
  /** Lower comes first in "Popular right now", until real activity numbers exist. */
  popularity: number;
  /** Games with separate routes or paths: the question and the choices. `when` says when in the game players choose
   *  ("You choose in Chapter 8"), so a new player knows they can wait (the home's route line, docs/app-design.md). */
  paths?: { question: string; when?: string; options: { key: Route; label: string; note: string }[] };
  /** Who started it, for a game a Builder started (docs/games.md): they can't vote to launch their own game. */
  createdBy?: string;
  /** Page addresses that have moved, old → new, so old links and bookmarks still land. */
  movedPages?: Record<string, string>;
  /** Other names players search by ("oot", "zelda"), lowercase. The front page's search puts the game first when one
   *  of these, its names or their initials match (src/lib/game-search.ts). */
  aliases?: string[];
  /** The game's own symbols (docs/blocks/items.md, "Symbols"): picked from Village's library, each with its name and hue.
   *  Items are tagged only from these. Missing: none yet. */
  symbols?: GameSymbol[];
}

/** Fortune's Weave's symbols (docs/blocks/items.md): the library's, under the names the game uses. The live set is
 *  the one 20261215000000_item_symbols.sql put in the database; this is the fallback until it runs. */
function FORTUNES_WEAVE_SYMBOLS(): GameSymbol[] {
  return ['fire', 'thunder', 'ice', 'wind', 'dark', 'light', 'vs-cavalry', 'vs-flying', 'vs-armored', 'vs-beasts', 'vs-undead',
    'curse', 'poison', 'heals', 'stop', 'silence', 'twice', 'ranged'].flatMap((id) => {
    const s = LIBRARY.find((x) => x.id === id);
    return s ? [{ id: s.id, name: s.name, glyph: s.glyph, color: s.color }] : [];
  });
}

/** The two launch games, as they were before games moved to the database: the fallback, never the list to read. */
export const STARTER_GAMES: Game[] = [
  {
    id: 'fortunes-weave',
    title: "Fire Emblem: Fortune's Weave",
    shortTitle: "Fortune's Weave",
    platform: 'Nintendo Switch 2',
    releaseDate: '2026-09-17',
    status: 'live',
    paths: {
      question: 'Which Flame Lord are you playing?',
      options: [
        { key: 'cai', label: 'Cai', note: 'Ribeira Winds · Fox' },
        { key: 'dietrich', label: 'Dietrich', note: 'House Lamine · Lion' },
        { key: 'theodora', label: 'Theodora', note: "Megaira's Beacon · Wolf" },
        { key: 'leda', label: 'Leda', note: 'Rose Tempest · Eagle' },
      ],
    },
    next: 'Expansion Pass Wave 2 this holiday',
    hue: 'berry',
    genre: 'Tactics RPG',
    // nintendo.com, its store page: Developer and Publisher.
    madeBy: 'Intelligent Systems, published by Nintendo',
    shade: 'fantasy',
    popularity: 1,
    // Classes got a Page of its own (2026-11-11); class entries are found wherever they are now.
    movedPages: { 'units-and-classes': 'units' },
    aliases: ['fe', 'fire emblem', 'fefw'],
    symbols: FORTUNES_WEAVE_SYMBOLS(),
  },
  {
    id: 'ocarina-of-time',
    title: 'The Legend of Zelda: Ocarina of Time',
    shortTitle: 'Ocarina of Time',
    platform: 'Nintendo Switch 2',
    releaseDate: '2026-11-05',
    status: 'prelaunch',
    next: 'Out now on Switch 2. The Workshop is open: help build its app',
    hue: 'leaf',
    genre: 'Action-adventure',
    // nintendo.com, its store page: it names a publisher and no developer.
    madeBy: 'published by Nintendo',
    shade: 'fantasy',
    popularity: 2,
    aliases: ['oot', 'zelda', 'loz', 'tloz', 'legend of zelda'],
  },
];


/** The games players see listed (the front page, search, share pictures): not ones still being built. */
export const listed = (games: Game[]) => games.filter((g) => g.status !== 'building');

export function daysUntil(isoDate: string, from = new Date()): number {
  const target = new Date(isoDate + 'T00:00:00');
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
