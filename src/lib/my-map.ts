// My map (docs/blocks/world.md, "My map"): a player's own world in a game where everyone's is different. Pins sit on a plain
// grid, or faintly over the community's map picture, in percent (0 to 100) of the map as it shows. Each pin is an entry or a
// whole Block the game already has. In every other game with a map picture ("Your pins"), a player's pins sit over the community's
// own map, in percent of the picture's upload as the community's are, and a pin can be a note instead. Plain helpers, tested in
// my-map.test.ts; the rules that matter are the database's (supabase/migrations/20270108000000_map_overlay.sql).

import { entryHref } from './chat-target.ts';
import type { Block, EntryContent, Page, Tint } from '../data/pages/types.ts';
import { rankNames } from './search.ts';
import { tagValues } from './tags.ts';
import { cleanPin, cleanSpot, FIRST_MAP, GROUP, groupSymbol, mapOf } from './world-map.ts';

/** The most pins in one game, the longest label and note, and the grid's size (its squares are 80 across). As in save_my_map. */
export const MY_MAP_PINS = 200, LABEL_MAX = 40, NOTE_MAX = 80;
export const GRID = { w: 1600, h: 1280, cell: 80 };
/** The address under a game a shared map opens at. */
export const MY_MAP_PATH = 'my-map';
export const sharedMapPath = (game: string, id: string) => `/g/${game}/${MY_MAP_PATH}/${id}`;

/** `id` is this screen's own, never saved: the same entry can be pinned more than once. `thing`: "card:<uuid>" or "block:<key>", or
 *  empty for a note. `on`: the map Block it's over (none: on My map's own grid), and `map` which of its maps (none: its first). */
export interface MyPin { id: string; x: number; y: number; thing: string; label?: string; note?: string; on?: string; map?: string }
export interface MyMap { base?: string; pins: MyPin[] }
export const EMPTY_MAP: MyMap = { pins: [] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, KEY = /^[a-z0-9-]{2,48}$/;
let made = 0;
export const newPinId = () => `pin-${++made}`;

const words = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');
export const cleanLabel = (s: unknown) => words(s, LABEL_MAX);
export const cleanNote = (s: unknown) => words(s, NOTE_MAX);
/** The pins over one of a map Block's maps (its first when none is named), or (no Block given) on My map's own grid. */
export const pinsOver = (pins: MyPin[], on?: string, map = FIRST_MAP) => pins.filter((p) => p.on === on && (p.map ?? FIRST_MAP) === map);
/** Whether players can keep pins in a game: My map is on, or one of its maps has a picture. The database's rule is my_map_on. */
export const keepsPins = (game: { myMap?: boolean } | null | undefined, pages: Page[]) =>
  Boolean(game && (game.myMap || pages.some((p) => p.blocks.some((b) => b.look === 'map' && mapOf(b)))));

/** A map as it's kept (this device's copy, or the database's), with anything that isn't a pin left out. */
export function readMap(v: unknown): MyMap {
  const m = (v && typeof v === 'object' ? v : {}) as { base?: unknown; pins?: unknown };
  const pins = (Array.isArray(m.pins) ? m.pins : []).flatMap((p: Record<string, unknown> | null): MyPin[] => {
    const spot = cleanSpot(p);
    const card = typeof p?.card === 'string' && UUID.test(p.card) ? p.card : null;
    const block = typeof p?.block === 'string' && KEY.test(p.block) ? p.block : null;
    const note = cleanNote(p?.note);
    if (!spot || [card, block, note].filter(Boolean).length !== 1) return [];
    const label = note ? '' : cleanLabel(p?.label), map = cleanPin(p)?.map, on = typeof p?.on === 'string' && KEY.test(p.on) ? { on: p.on, ...(map ? { map } : {}) } : {};
    return [{ id: newPinId(), ...spot, thing: card ? `card:${card}` : block ? `block:${block}` : '', ...(note ? { note } : {}), ...(label ? { label } : {}), ...on }];
  }).slice(0, MY_MAP_PINS);
  return { ...(typeof m.base === 'string' && m.base ? { base: m.base } : {}), pins };
}

/** A map as the database keeps it. */
export function toSaved(m: MyMap) {
  return {
    ...(m.base ? { base: m.base } : {}),
    pins: m.pins.map(({ x, y, thing, label, note, on, map }) => {
      const said = cleanLabel(label), cut = thing.indexOf(':'), over = on ? { on, ...(map ? { map } : {}) } : {};
      return note ? { x, y, note: cleanNote(note), ...over } : { x, y, [thing.slice(0, cut)]: thing.slice(cut + 1), ...(said ? { label: said } : {}), ...over };
    }),
  };
}

// ---------------------------------------------------------------- What can be pinned

/** One entry: its card, its name in the address, its name, its symbol (when its Block has one for it), and whether it's a spoiler. */
export interface ShelfThing { c: string; s: string; n: string; y?: string; x?: 1 }
/** A Block and what's in it, light enough to send whole. No pictures: pins and chips only ever show Village's own symbols. */
export interface Shelf { block: string; title: string; icon: string; type: Block['type']; page: string; tint: Tint; things: ShelfThing[] }

/** Something a pin can be. */
export interface MapThing {
  key: string; name: string;
  /** Its Block's name ("Habitats"). */
  where: string;
  tint: Tint;
  /** A symbol, or none: its initials show. */
  symbol?: string;
  href: string;
  /** Opens on its Page (a Block, a guide, a timeline row); the rest open as a card. */
  inPage?: boolean;
  spoiler?: boolean;
}

/** Not things in a world: they rank or plan what other Blocks hold. */
const NOT_PINNED: Block['type'][] = ['tierlist', 'planner'];

function symbolOf(b: Pick<Block, 'symbols' | 'filters' | 'look'>, e: Pick<EntryContent, 'categories'>): string | undefined {
  const tags = e.categories ?? {}, set = b.symbols ?? {};
  const first = tagValues(tags[b.filters?.[0] ?? '']).map((v) => set[v]).find(Boolean);
  return first ?? Object.values(tags).flatMap(tagValues).map((v) => set[v]).find(Boolean) ?? (b.look === 'map' ? groupSymbol(tags[GROUP]) : undefined);
}

export const shelvesOf = (pages: Page[]): Shelf[] => pages.flatMap((p) => p.blocks.filter((b) => !NOT_PINNED.includes(b.type)).map((b): Shelf => ({
  block: b.id, title: b.title, icon: b.icon, type: b.type, page: p.id, tint: p.tint,
  things: b.entries.flatMap((e) => {
    if (e.header || !e.ref?.card) return [];
    const y = symbolOf(b, e);
    return [{ c: e.ref.card, s: e.id, n: e.name, ...(y ? { y } : {}), ...(e.spoiler ? { x: 1 as const } : {}) }];
  }),
})));

const inPage = (t: Block['type']) => t === 'guide' || t === 'timeline';
export const blockAsThing = (game: string, s: Shelf): MapThing =>
  ({ key: `block:${s.block}`, name: s.title, where: 'Block', tint: s.tint, symbol: s.icon, href: `/g/${game}/${s.page}#${s.block}`, inPage: true });
export const entryAsThing = (game: string, s: Shelf, t: ShelfThing): MapThing => ({
  key: `card:${t.c}`, name: t.n, where: s.title, tint: s.tint, ...(t.y ? { symbol: t.y } : {}),
  href: entryHref(game, { page: s.page, block: s.block, slug: t.s, type: s.type }),
  ...(inPage(s.type) ? { inPage: true } : {}), ...(t.x ? { spoiler: true } : {}),
});

/** Everything that can be pinned, by its key. */
export function thingsByKey(game: string, shelves: Shelf[]): Map<string, MapThing> {
  const all = new Map<string, MapThing>();
  for (const s of shelves) {
    all.set(`block:${s.block}`, blockAsThing(game, s));
    for (const t of s.things) all.set(`card:${t.c}`, entryAsThing(game, s, t));
  }
  return all;
}

/** How many chips the picker shows before more typing is needed. */
export const PICKS = 48;
/**
 * The chips for what's typed, in one Block or all of them: `list`, how many more there are, and how many spoilers were left out. With
 * nothing typed, the picked Block's own entries, after the Block itself; with no Block picked either, nothing, since the Blocks are the chips.
 */
export function picksFor(game: string, shelves: Shelf[], only: string | null, typed: string, spoilers: boolean): { list: MapThing[]; more: number; hidden: number } {
  const from = only ? shelves.filter((s) => s.block === only) : shelves, q = typed.trim();
  if (!q && !only) return { list: [], more: 0, hidden: 0 };
  const all = from.flatMap((s) => [blockAsThing(game, s), ...s.things.map((t) => entryAsThing(game, s, t))]);
  const found = q ? rankNames(all, q, (t) => t.name) : all;
  const shown = spoilers ? found : found.filter((t) => !t.spoiler);
  return { list: shown.slice(0, PICKS), more: Math.max(0, shown.length - PICKS), hidden: found.length - shown.length };
}

// ---------------------------------------------------------------- Where a new pin lands

/** How far apart two pins sit when one is put down for the player, in percent across. */
const APART = 9;
/** The free spot nearest the one asked for, so a new pin never lands on another (they'd become a count). */
export function freeSpot(pins: Pick<MyPin, 'x' | 'y'>[], at = { x: 50, y: 50 }): { x: number; y: number } {
  // Percent down is of a shorter side, so it counts for less.
  const down = GRID.h / GRID.w;
  const free = (s: { x: number; y: number }) => pins.every((p) => Math.hypot(p.x - s.x, (p.y - s.y) * down) >= APART);
  for (let ring = 0; ring < 14; ring++) {
    const steps = ring ? ring * 6 : 1;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const s = { x: Math.round((at.x + Math.cos(a) * ring * APART) * 10) / 10, y: Math.round((at.y + (Math.sin(a) * ring * APART) / down) * 10) / 10 };
      if (s.x >= 4 && s.x <= 96 && s.y >= 4 && s.y <= 96 && free(s)) return s;
    }
  }
  return at;
}

// ---------------------------------------------------------------- A shared map

/** What public.shared_map answers: never the labels, the notes or the account. */
export interface SharedAnswer { id: string; game: string; updated_at: string; base: string | null; maker: string; pins: unknown }
export const mapTitle = (maker: string) => `${maker}’s map`;
export const pinCount = (n: number) => `${n} ${n === 1 ? 'pin' : 'pins'}`;

/** Database errors in words a player can act on. */
export function mapError(message: string): string {
  if (/fetch|network|load failed/i.test(message)) return "Couldn't reach the village. Your map is kept on this device.";
  if (/save_my_map|share_my_map|player_maps|schema cache|does not exist|PGRST/i.test(message)) return "Saving to your account isn't switched on yet. Your map is kept on this device.";
  if (/row-level security|permission|JWT/i.test(message)) return "That wasn't allowed. Try signing in again.";
  return message;
}
