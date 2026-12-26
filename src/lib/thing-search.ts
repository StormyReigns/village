// What "#" can point at in a chat (docs/chat.md, "Step 8"): any Block or entry, in any game, found by name. The box knows
// its own game's already; the other games' come from /api/things. Both use the search in search.ts (rankNames).

import type { Block, EntryContent, Page } from '../data/pages/types.ts';
import { blockThread, entryThread, type ThreadKey } from './threads.ts';
import { rankNames } from './search.ts';
import { tagValues } from './tags.ts';

/** One row of the "#" list. */
export interface PickThing {
  key: ThreadKey;
  name: string;
  /** What kind of thing, in the game's own word: "Unit", "Item", "Location", "Block". */
  tag: string;
  tint?: Page['tint'];
  /** Its picture, else its symbol. */
  picture?: string;
  frame?: EntryContent['iconFrame'];
  symbol: string;
  block?: boolean;
  spoiler?: boolean;
}
/** The same, saying which game it's in. */
export interface GameThing extends PickThing { game: string }

/** At most this many rows. */
export const PICK_ROWS = 8;
/** With matches in other games too, at least this many rows are kept for them (as many as there are). */
const FOR_OTHERS = 3;

const BY_TYPE: Partial<Record<Block['type'], string>> = { characters: 'Character', items: 'Item', classes: 'Class', guide: 'Guide', checklist: 'Checklist', timeline: 'Story' };

/** One of a Block's entries, in a word: "Units" gives "Unit". A title that isn't a plain plural goes by its type. */
export function entryTag(block: Pick<Block, 'type' | 'title'> & Partial<Pick<Block, 'look'>>): string {
  const t = block.title.trim();
  if (block.type !== 'guide' && /[a-z]s$/.test(t) && !/ss$/.test(t) && !/ (and|or|of) /i.test(t)) {
    return t.replace(/ies$/, 'y').replace(/(ss|sh|ch|x)es$/, '$1').replace(/s$/, (s, at, all) => (all[at - 1] === 's' ? s : ''));
  }
  return BY_TYPE[block.type] ?? (block.look === 'map' ? 'Location' : 'Entry');
}

type Placed = Pick<Block, 'id' | 'type' | 'title' | 'icon' | 'look' | 'symbols' | 'filters' | 'entries'>;

export function entryThing(block: Omit<Placed, 'entries'>, tint: Page['tint'] | undefined, e: EntryContent, key: ThreadKey): PickThing {
  const set = block.symbols ?? {}, tags = e.categories ?? {};
  const symbol = tagValues(tags[block.filters?.[0] ?? '']).map((v) => set[v]).find(Boolean) ?? Object.values(tags).flatMap(tagValues).map((v) => set[v]).find(Boolean) ?? block.icon;
  return { key, name: e.name, tag: entryTag(block), tint, symbol, ...(e.icon ? { picture: e.icon, frame: e.iconFrame } : {}), ...(e.spoiler ? { spoiler: true } : {}) };
}
export const blockThing = (block: Pick<Block, 'id' | 'title' | 'icon'>, tint: Page['tint'] | undefined): PickThing =>
  ({ key: blockThread(block.id), name: block.title, tag: 'Block', tint, symbol: block.icon, block: true });

/** Everything on a Page: its Blocks, then their entries (not the headings between them). */
export const thingsOn = (tint: Page['tint'], blocks: Placed[]): PickThing[] => [
  ...blocks.map((b) => blockThing(b, tint)),
  ...blocks.flatMap((b) => b.entries.filter((e) => !e.header).map((e) => entryThing(b, tint, e, entryThread(b.id, e)))),
];

/** The things that fit what's typed. A spoiler only shows to someone who has spoilers on for its game, as in the app. */
export const findThings = <T extends PickThing>(things: T[], query: string, spoilers: (t: T) => boolean): T[] =>
  rankNames(things.filter((t) => !t.spoiler || spoilers(t)), query, (t) => t.name);

/**
 * The rows to show: the game you're in first, then the others. Until the others have answered (`others` null), only the
 * rows that will stay, so nothing moves under a finger as they arrive.
 */
export function mixThings<T extends { game: string; key: string }>(mine: T[], others: T[] | null): T[] {
  const kept = PICK_ROWS - (others ? Math.min(others.length, FOR_OTHERS) : FOR_OTHERS);
  return [...mine.slice(0, kept), ...(others ?? [])].slice(0, PICK_ROWS);
}

/** Two things by one name in a message ("Beth" in two games): the second says its game too. */
export function pickLabel(name: string, token: string, gameName: string, picked: { label: string; token: string }[]) {
  return picked.some((p) => p.label === name && p.token !== token) ? `${name} (${gameName})` : name;
}
