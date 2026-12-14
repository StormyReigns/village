// Symbols (docs/blocks/items.md, "Symbols"; Matt, 2026-12-13): Village's base library of symbols that work in
// every skin, and a game's own set made from it. A builder picks the game's set from the library (each with its
// name and color), and items are tagged only from that set, so the same thing always has the same symbol. Made
// for Items first; any Block can use the set later through a list field with `symbols: true`.
//
// A symbol is a glyph from Icon.tsx drawn in white on one of the eight Page hues, so each skin's shade (and
// wordColor in dark skins) already handles it. The database checks a game's set the same way
// (game_symbols_ok in supabase/migrations/20261215000000_item_symbols.sql): keep the two in step.

import type { Tint } from '../data/pages/types.ts';

/** The eight Page hues a symbol can take. */
export const SYMBOL_HUES: Tint[] = ['berry', 'sun', 'plum', 'sky', 'teal', 'leaf', 'indigo', 'slate'];

export type SymbolGroup = 'element' | 'status' | 'versus' | 'trait';
export const GROUP_NAMES: Record<SymbolGroup, string> = { element: 'Elements', status: 'Status effects', versus: 'Effective against', trait: 'Traits' };

/** One symbol in the library: a stable id, a starting name and hue, and its glyph (a name in Icon.tsx). */
export interface LibrarySymbol { id: string; name: string; glyph: string; color: Tint; group: SymbolGroup }

/** One symbol in a game's set: an id that never changes (items keep it), and the name and hue the game gave it. */
export interface GameSymbol { id: string; name: string; glyph: string; color: Tint }

export const LIBRARY: LibrarySymbol[] = [
  // Elements
  { id: 'fire', name: 'Fire', glyph: 'Flame', color: 'berry', group: 'element' },
  { id: 'ice', name: 'Ice', glyph: 'Snowflake', color: 'sky', group: 'element' },
  { id: 'thunder', name: 'Thunder', glyph: 'Zap', color: 'sun', group: 'element' },
  { id: 'wind', name: 'Wind', glyph: 'Wind', color: 'teal', group: 'element' },
  { id: 'water', name: 'Water', glyph: 'Waves', color: 'sky', group: 'element' },
  { id: 'earth', name: 'Earth', glyph: 'Mountain', color: 'leaf', group: 'element' },
  { id: 'nature', name: 'Nature', glyph: 'Leaf', color: 'leaf', group: 'element' },
  { id: 'light', name: 'Light', glyph: 'Sparkles', color: 'sun', group: 'element' },
  { id: 'holy', name: 'Holy', glyph: 'Cross', color: 'indigo', group: 'element' },
  { id: 'dark', name: 'Dark', glyph: 'Moon', color: 'plum', group: 'element' },
  { id: 'arcane', name: 'Arcane', glyph: 'WandSparkles', color: 'indigo', group: 'element' },
  // Status effects
  { id: 'poison', name: 'Poison', glyph: 'Biohazard', color: 'leaf', group: 'status' },
  { id: 'burn', name: 'Burn', glyph: 'FlameKindling', color: 'berry', group: 'status' },
  { id: 'freeze', name: 'Freeze', glyph: 'Snowflake', color: 'indigo', group: 'status' },
  { id: 'sleep', name: 'Sleep', glyph: 'BedSingle', color: 'indigo', group: 'status' },
  { id: 'silence', name: 'Silence', glyph: 'MicOff', color: 'slate', group: 'status' },
  { id: 'curse', name: 'Curse', glyph: 'Skull', color: 'plum', group: 'status' },
  { id: 'confuse', name: 'Confuse', glyph: 'Shuffle', color: 'plum', group: 'status' },
  { id: 'bleed', name: 'Bleed', glyph: 'Droplets', color: 'berry', group: 'status' },
  { id: 'blind', name: 'Blind', glyph: 'EyeOff', color: 'slate', group: 'status' },
  { id: 'slow', name: 'Slow', glyph: 'Snail', color: 'teal', group: 'status' },
  { id: 'stop', name: 'Stops moving', glyph: 'CircleSlash', color: 'slate', group: 'status' },
  // Effective against
  { id: 'vs-cavalry', name: 'Effective vs cavalry', glyph: 'ChessKnight', color: 'slate', group: 'versus' },
  { id: 'vs-flying', name: 'Effective vs flying', glyph: 'Feather', color: 'sky', group: 'versus' },
  { id: 'vs-armored', name: 'Effective vs armored', glyph: 'Shield', color: 'slate', group: 'versus' },
  { id: 'vs-beasts', name: 'Effective vs beasts', glyph: 'PawPrint', color: 'leaf', group: 'versus' },
  { id: 'vs-undead', name: 'Effective vs undead', glyph: 'Ghost', color: 'plum', group: 'versus' },
  { id: 'vs-monsters', name: 'Effective vs monsters', glyph: 'Bug', color: 'teal', group: 'versus' },
  { id: 'vs-dragons', name: 'Effective vs dragons', glyph: 'Egg', color: 'berry', group: 'versus' },
  // Traits
  { id: 'heals', name: 'Heals', glyph: 'HeartPulse', color: 'leaf', group: 'trait' },
  { id: 'drain', name: 'Drains life', glyph: 'HeartCrack', color: 'berry', group: 'trait' },
  { id: 'twice', name: 'Strikes twice', glyph: 'Repeat2', color: 'sun', group: 'trait' },
  { id: 'ranged', name: 'Long range', glyph: 'Crosshair', color: 'teal', group: 'trait' },
  { id: 'crit', name: 'High crit', glyph: 'Target', color: 'berry', group: 'trait' },
  { id: 'speed', name: 'Speed', glyph: 'Gauge', color: 'teal', group: 'trait' },
  { id: 'guard', name: 'Protects', glyph: 'ShieldPlus', color: 'sky', group: 'trait' },
  { id: 'area', name: 'Area', glyph: 'Radius', color: 'sun', group: 'trait' },
  { id: 'support', name: 'Support', glyph: 'HandHelping', color: 'leaf', group: 'trait' },
  { id: 'unbreakable', name: 'Never breaks', glyph: 'Infinity', color: 'slate', group: 'trait' },
  { id: 'rare', name: 'One of a kind', glyph: 'Gem', color: 'plum', group: 'trait' },
  { id: 'personal', name: 'One user only', glyph: 'Crown', color: 'sun', group: 'trait' },
  { id: 'move', name: 'Moves units', glyph: 'Footprints', color: 'teal', group: 'trait' },
];

/** Every glyph a symbol can use (the library's), for checking a game's set. */
export const SYMBOL_GLYPHS = [...new Set(LIBRARY.map((s) => s.glyph))];

/** The most symbols a game's set holds (the database checks the same). */
export const MAX_GAME_SYMBOLS = 60;

/**
 * A game's set as stored (games.symbols), each value checked: an id of lowercase letters, digits and dashes, a name
 * of 1 to 40 characters, a library glyph and a Page hue; each id once. Anything else is left out. Undefined when
 * there's no list at all (a database from before the column, so the starter game's set is used).
 */
export function gameSymbolsOf(v: unknown): GameSymbol[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const seen = new Set<string>();
  return v.flatMap((x) => {
    const s = x as Partial<GameSymbol> | null;
    if (!s || typeof s.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(s.id) || seen.has(s.id)) return [];
    const name = typeof s.name === 'string' ? s.name.trim() : '';
    if (!name || name.length > 40 || !SYMBOL_GLYPHS.includes(s.glyph ?? '') || !SYMBOL_HUES.includes(s.color as Tint)) return [];
    seen.add(s.id);
    return [{ id: s.id, name, glyph: s.glyph!, color: s.color as Tint }];
  }).slice(0, MAX_GAME_SYMBOLS);
}

/** A new symbol for a game's set from a library one. Its id is the library's, or the library's and a number when the
 *  set already has one from it ("fire-2"), so two from one glyph can live side by side. */
export function fromLibrary(lib: LibrarySymbol, set: GameSymbol[]): GameSymbol {
  let id = lib.id;
  for (let n = 2; set.some((s) => s.id === id); n++) id = `${lib.id}-${n}`;
  return { id, name: lib.name, glyph: lib.glyph, color: lib.color };
}

/** The symbol ids on an entry, from a symbols field's text (one id per line), each once and only those in the set. */
export function symbolIds(text: string | undefined, set: GameSymbol[]): string[] {
  const known = new Set(set.map((s) => s.id));
  return [...new Set((text ?? '').split('\n').map((l) => l.trim()).filter((l) => known.has(l)))];
}

/**
 * Where to get it: the kinds of source a game has (Shop, Dungeon, Drop, Craft to start), each with a glyph. Kept on the
 * "Where to get it" list field as `sources`; a line reads "Shop: Dagsion Armorer". A line whose start isn't a kind
 * shows as plain text, as before.
 */
export interface SourceKind { name: string; symbol?: string }
export const SOURCE_PRESETS: SourceKind[] = [
  { name: 'Shop', symbol: 'Store' }, { name: 'Dungeon', symbol: 'DoorOpen' }, { name: 'Drop', symbol: 'Swords' }, { name: 'Craft', symbol: 'Hammer' },
];
/** Glyphs a source kind can use. */
export const SOURCE_GLYPHS = ['Store', 'DoorOpen', 'Swords', 'Hammer', 'Package', 'ArrowLeftRight', 'MapPin', 'ScrollText', 'UserRound', 'Coins', 'Lock', 'Gift', 'Anchor', 'Sprout', 'Pickaxe', 'Trophy'];

/** A "Where to get it" line split into its kind (when it starts with one, any case) and the rest. */
export function sourceLine(line: string, kinds: SourceKind[]): { kind?: SourceKind; text: string } {
  const at = line.indexOf(':');
  if (at > 0) {
    const head = line.slice(0, at).trim().toLowerCase();
    const kind = kinds.find((k) => k.name.toLowerCase() === head);
    if (kind) return { kind, text: line.slice(at + 1).trim() };
  }
  return { text: line.trim() };
}
