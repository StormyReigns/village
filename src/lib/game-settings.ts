// A game's settings suggested as a Draft (supabase/migrations/20261204000000_game_settings.sql; docs/games.md,
// slice 4): its name, short name, platform, release date, kind, look, cover and routes, as the games table keeps
// them, and what a Draft changes in plain words for its card. Its Pages' names too (20261231950000_page_names.sql):
// those live in app_pages, and a rename never changes a Page's address (its key).

import type { Shade } from './shades.ts';
import { SKINS, type Skin } from './skins.ts';
import { gameSymbolsOf, type GameSymbol } from './symbol-library.ts';
import type { Page } from '../data/pages/types.ts';

/** One route: its key never changes (entries keep it), its name and note can. */
export interface RouteOptionRow { key: string; label: string; note: string }
/** `when`: when in the game players choose ("You choose in Chapter 8"), optional; kept inside paths, so no new column. */
export interface PathsRow { question: string; when?: string; options: RouteOptionRow[] }

/** A Page's names: its key is its address and never changes; `short` is its word in the phone's bottom bar. */
export interface PageName { key: string; title: string; short: string }
/** A Page as its row shows it in Game settings. */
export interface NamedPage extends PageName { icon: string; tint: Page['tint'] }

/** A game's settings, as the games table keeps them (the Draft's "before" is exactly this). */
export interface GameSettings {
  title: string;
  shortTitle: string | null;
  platform: string | null;
  releaseDate: string | null;
  genre: string | null;
  /** Who made it, as one line (src/lib/made-by.ts). */
  madeBy: string | null;
  shade: Shade | null;
  /** The skin a visitor sees until they pick their own (docs/skins.md): null is Clean. */
  defaultSkin: Skin | null;
  /** Each player can lay out their own map (docs/blocks/world.md, "My map"). */
  myMap: boolean;
  /** A path in the guide-pictures bucket ("game/person/file.webp"), or a file in /public for a starter game. */
  cover: string | null;
  paths: PathsRow | null;
  /** The game's symbols (docs/blocks/items.md): null until it has a set. */
  symbols: GameSymbol[] | null;
}
/** What a Draft can change: the game's own settings, and the names of any of its Pages. */
export interface SettingsPatch extends Partial<GameSettings> { pages?: PageName[] }
export type SettingKey = keyof GameSettings;
export const SETTING_KEYS: SettingKey[] = ['title', 'shortTitle', 'platform', 'releaseDate', 'genre', 'madeBy', 'shade', 'defaultSkin', 'myMap', 'cover', 'paths', 'symbols'];

/** A Draft's content: the settings it changes, and those settings as they were when it was sent. */
export interface GameSettingsContent {
  name: string; sections: []; categories: Record<string, never>;
  game: SettingsPatch;
  before: SettingsPatch;
}

/** A games row as settings. */
export function settingsOfRow(r: Record<string, unknown>): GameSettings {
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    title: str(r.title) ?? '', shortTitle: str(r.short_title), platform: str(r.platform), releaseDate: str(r.release_date),
    genre: str(r.genre), madeBy: str(r.made_by), shade: str(r.shade) as Shade | null, defaultSkin: str(r.default_skin) as Skin | null, myMap: r.my_map === true, cover: str(r.cover), paths: (r.paths as PathsRow | null) ?? null,
    symbols: Array.isArray(r.symbols) ? (r.symbols as GameSymbol[]) : null,
  };
}

/** Two values alike, whatever order their keys are in: the database hands routes back with their keys reordered
 *  (jsonb), so a plain JSON.stringify saw routes nobody touched as changed. */
function same(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => (Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, norm(x)])) : v);
  return JSON.stringify(norm(a ?? null)) === JSON.stringify(norm(b ?? null));
}

/** The settings that differ, each as the Draft sends it. */
export function changedSettings(was: GameSettings, now: GameSettings): Partial<GameSettings> {
  const out: Partial<GameSettings> = {};
  for (const k of SETTING_KEYS) if (!same(was[k], now[k])) (out as Record<string, unknown>)[k] = now[k];
  return out;
}

/** The longest a Page's name and its word in the bottom bar can be here (a new Page's too, AddBlock.tsx). */
export const PAGE_NAME_MAX = 40, PAGE_SHORT_MAX = 12;
const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');

/** The bottom bar's word for a Page's name: the name if it fits, else its first real word ("The Lost Woods": "Lost"). */
export function shortFor(title: string): string {
  const t = tidy(title);
  if (t.length <= PAGE_SHORT_MAX) return t;
  const words = t.split(' ');
  return ((words.length > 1 && /^(the|a|an)$/i.test(words[0]) ? words[1] : words[0]) ?? '').slice(0, PAGE_SHORT_MAX);
}

/** The Pages whose names differ, tidied, and those same Pages as they were. */
export function renamedPages(was: PageName[], now: PageName[]): { pages: PageName[]; before: PageName[] } {
  const old = new Map(was.map((p) => [p.key, p]));
  const pages = now.map(({ key, title, short }) => ({ key, title: tidy(title), short: tidy(short) || shortFor(title) }))
    .filter((p) => { const w = old.get(p.key); return w && (w.title !== p.title || w.short !== p.short); });
  return { pages, before: pages.map(({ key }) => { const w = old.get(key)!; return { key, title: w.title, short: w.short }; }) };
}

/** What's wrong with the Pages' names, or null. The database checks the same (rename_pages). */
export function pageNamesProblem(pages: PageName[]): string | null {
  const seen = new Set<string>();
  for (const p of pages) {
    const t = tidy(p.title).toLowerCase();
    if (!t) return 'Every Page needs a name.';
    if (seen.has(t)) return `Two Pages are called ${tidy(p.title)}. Give each its own name.`;
    seen.add(t);
  }
  return null;
}

/** A Draft's content: what changes, and what it changes from (exactly as the row had it). */
export function settingsContent(was: GameSettings, now: GameSettings, renamed?: { pages: PageName[]; before: PageName[] }): GameSettingsContent {
  const game: SettingsPatch = changedSettings(was, now);
  const before: SettingsPatch = Object.fromEntries(Object.keys(game).map((k) => [k, was[k as SettingKey] ?? null]));
  if (renamed?.pages.length) { game.pages = renamed.pages; before.pages = renamed.before; }
  return { name: `New settings for ${now.shortTitle || now.title}`, sections: [], categories: {}, game, before };
}

/** A Draft's content as game settings, or null when it isn't. */
export function gameSettingsOf(content: unknown): GameSettingsContent | null {
  const c = content as Partial<GameSettingsContent> | null;
  if (!c || typeof c !== 'object' || !c.game || typeof c.game !== 'object' || !Object.keys(c.game).length) return null;
  return { ...(c as GameSettingsContent), before: c.before && typeof c.before === 'object' ? c.before : {} };
}

const SHADE_WORDS: Record<string, string> = { fantasy: 'Fantasy and adventure', cozy: 'Cozy', shooter: 'Action and shooters', openworld: 'Open world', standard: 'Something else' };
const day = (d?: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '');

/** What a Draft changes, one line each. */
export function settingsChanges(before: SettingsPatch, game: SettingsPatch): string[] {
  const out: string[] = [];
  const pages = new Map((Array.isArray(before.pages) ? before.pages : []).map((p) => [p.key, p]));
  for (const p of Array.isArray(game.pages) ? game.pages : []) {
    const w = pages.get(p.key);
    if (w?.title !== p.title) out.push(`Renames the Page ${w?.title ?? p.key} to ${p.title}`);
    else if (w.short !== p.short) out.push(`In the phone's bottom bar, ${p.title} is ${p.short}`);
  }
  if ('title' in game) out.push(`Name: ${game.title}`);
  if ('shortTitle' in game) out.push(`Players call it ${game.shortTitle}`);
  if ('platform' in game) out.push(`Played on ${game.platform}`);
  if ('releaseDate' in game) out.push(`Comes out ${day(game.releaseDate)}`);
  if ('genre' in game) out.push(`Kind of game: ${game.genre}`);
  if ('madeBy' in game) out.push(game.madeBy ? `Who made it: ${game.madeBy}` : 'Takes away the line on who made it');
  if ('shade' in game) out.push(`Look: ${SHADE_WORDS[game.shade ?? 'standard']}`);
  if ('defaultSkin' in game) out.push(`Default skin: ${SKINS.find((x) => x.id === (game.defaultSkin ?? 'clean'))?.label ?? game.defaultSkin}`);
  if ('myMap' in game) out.push(game.myMap ? 'Turns on My map: each player can lay out their own world' : 'Turns off My map');
  if ('cover' in game) out.push(game.cover ? (before.cover ? 'A new cover picture' : 'Adds a cover picture') : 'Takes the cover picture away');
  if ('paths' in game && game.paths) {
    const was = new Map((before.paths?.options ?? []).map((o) => [o.key, o]));
    if (!before.paths) out.push(`Routes: "${game.paths.question}" ${game.paths.options.map((o) => o.label).join(', ')}`);
    else {
      if (before.paths.question !== game.paths.question) out.push(`The route question: "${game.paths.question}"`);
      if ((before.paths.when ?? '') !== (game.paths.when ?? '')) out.push(game.paths.when ? `When players choose: "${game.paths.when}"` : 'No line on when players choose');
      for (const o of game.paths.options) {
        const w = was.get(o.key);
        if (!w) out.push(`Adds the route ${o.label}`);
        else if (w.label !== o.label) out.push(`Renames the route ${w.label} to ${o.label}`);
        else if ((w.note ?? '') !== (o.note ?? '')) out.push(`A new note for ${o.label}`);
      }
    }
  }
  if ('symbols' in game) {
    const was = new Map((before.symbols ?? []).map((x) => [x.id, x]));
    const now = gameSymbolsOf(game.symbols) ?? [];
    const added = now.filter((x) => !was.has(x.id)).map((x) => x.name);
    const gone = [...was.values()].filter((x) => !now.some((y) => y.id === x.id)).map((x) => x.name);
    if (added.length) out.push(`Symbols: + ${added.join(', ')}`);
    if (gone.length) out.push(`Symbols: − ${gone.join(', ')}`);
    for (const x of now) {
      const w = was.get(x.id);
      if (w && w.name !== x.name) out.push(`Renames the symbol ${w.name} to ${x.name}`);
      else if (w && (w.color !== x.color || w.glyph !== x.glyph)) out.push(`A new look for the symbol ${x.name}`);
    }
  }
  return out;
}

/** A new route's key, from its name: plain, and not one already there. */
export function routeKey(label: string, taken: string[]) {
  const base = label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'route';
  let key = base, n = 2;
  while (taken.includes(key)) key = `${base.slice(0, 21)}-${n++}`;
  return key;
}
