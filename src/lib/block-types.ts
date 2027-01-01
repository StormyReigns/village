// The Block types a Builder can add in the Workshop (Add Block), each with the player's question it
// answers, since Builders think in their game's words, not ours. A plain Collection is left out: Map and
// Foes replace it (docs/blocks/world.md). Checklist and Timeline are first versions that
// haven't had their design pass yet (docs/blocks/README.md).

import type { Block, BlockType } from '../data/pages/types.ts';
import { isSheets } from './planner.ts';
import { isRecipes } from './recipes.ts';

/** What Add Block offers: the types, Map, which is a Collection with the map look (docs/blocks/world.md), Sheets, which is a Planner with no party (docs/blocks/planner.md, "Sheets"), and Recipes, a Checklist
 *  with the recipe look on (docs/blocks/checklist.md, "Recipes"). */
export type AddType = BlockType | 'sheets' | 'recipes' | 'map';

/** The type a pick is saved as: Sheets are a Planner with no party, recipes a Checklist already set up, a map a Collection with the map look. */
export const savedAs = (t: AddType): BlockType => (t === 'sheets' ? 'planner' : t === 'recipes' ? 'checklist' : t === 'map' ? 'collection' : t);
/** What a new Block's entries are sorted by, before anyone sets it up. */
export const startFilters = (t: AddType): string[] =>
  (t === 'characters' ? ['Role or class'] : t === 'items' ? ['Type'] : t === 'classes' ? ['Tier'] : t === 'map' ? ['Region', 'Group'] : []);

export interface BlockTypeInfo {
  type: AddType;
  /** Our name for it. */
  name: string;
  /** The player's question it answers, in their words. */
  question: string;
  /** Its usual symbol (src/components/Icon.tsx). */
  icon: string;
  /** A name it often has in a game, as the title box's hint. */
  example: string;
  /** Works, but hasn't been designed properly yet. */
  firstVersion?: boolean;
}

export const BLOCK_TYPES: BlockTypeInfo[] = [
  { type: 'characters', name: 'Characters', question: "Who's who, and how do I get them on my side?", icon: 'Users', example: 'Units, Party members, Villagers' },
  { type: 'items', name: 'Items', question: "What's this for, and where do I get it?", icon: 'Backpack', example: 'Items, Weapons, Materials' },
  { type: 'classes', name: 'Classes', question: 'What can my characters become?', icon: 'Shield', example: 'Classes, Jobs, Specs' },
  { type: 'map', name: 'Map', question: 'Where is it, and what’s around it?', icon: 'MapPin', example: 'World map, Dungeons, Places' },
  { type: 'guide', name: 'Guides', question: 'How do I do this, or beat this?', icon: 'BookOpen', example: 'How to, Boss guides' },
  { type: 'tierlist', name: 'Tier list', question: "Who's good? Everyone ranks, and the lists add up", icon: 'Trophy', example: 'Unit tiers, Best weapons' },
  { type: 'planner', name: 'Planner', question: 'Who am I taking, and what will they become?', icon: 'ClipboardList', example: 'Your party, Your build' },
  { type: 'sheets', name: 'Sheets', question: 'What goes together, and what’s my plan?', icon: 'Table2', example: 'Your sheets, Farm plans' },
  { type: 'checklist', name: 'Checklist', question: 'What can I still miss, and what have I done?', icon: 'Hourglass', example: 'Last chances, Collectibles', firstVersion: true },
  { type: 'recipes', name: 'Recipes', question: 'What do I need for this, and what do I get?', icon: 'ScrollText', example: 'Recipes, Habitats, Crafting', firstVersion: true },
  { type: 'timeline', name: 'Timeline', question: 'What happens when, and where am I in the story?', icon: 'Flag', example: 'Story, Chapters, Dungeons', firstVersion: true },
];

export const blockTypeInfo = (type: AddType) => BLOCK_TYPES.find((t) => t.type === type);

/** Why a game can't have a Sheets Block, or null when it can. A player's sheets are the same wherever they
 *  open, so one is enough. */
export function sheetsProblem(blocks: (Pick<Block, 'type' | 'title' | 'planSetup'> & { page: { title: string } })[]): string | null {
  const there = blocks.find(isSheets);
  if (there) return `Already in the app: players’ sheets are in ${there.title}, on ${there.page.title}`;
  return blocks.some((b) => b.type !== 'tierlist' && b.type !== 'planner') ? null : 'Sheets pick from the app’s other Blocks, so add one of those first';
}

/** A Block's kind as builders read it in the Workshop: Add Block's own name and symbol for it, and the old Collection by its look. */
export function kindOf(block: Pick<Block, 'type' | 'look' | 'planSetup' | 'fields'>): { name: string; icon: string } {
  if (block.type === 'collection') return block.look === 'map' ? { name: 'Map', icon: 'MapPin' } : { name: 'Collection', icon: 'Package' };
  const info = blockTypeInfo(isSheets(block) ? 'sheets' : isRecipes(block) ? 'recipes' : block.type);
  return { name: info?.name ?? block.type, icon: info?.icon ?? 'Package' };
}

/** Our name for a type, with "a" or "an" ("a Collection" for the old type Add Block no longer offers). */
export const typeName = (type: BlockType) => {
  const name = type === 'collection' ? 'Collection' : blockTypeInfo(type)?.name ?? type;
  return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
};

/** The types an empty Block can change to (item 6 of Matt's Ocarina review): Add Block's, apart from the
 *  ones whose settings point at other Blocks. ship_setup in 20261129000000_block_type_drafts.sql keeps the
 *  same lists. */
export const RETYPE_TO: BlockType[] = ['characters', 'items', 'classes', 'guide', 'checklist', 'timeline'];
const RETYPE_FROM: BlockType[] = ['collection', ...RETYPE_TO];

/** The Tier list or Planner that works from this Block, if one does. */
export const usedBy = <T extends Pick<Block, 'id' | 'tierSetup' | 'planSetup'>>(id: string, blocks: T[]): T | undefined =>
  blocks.find((o) => o.id !== id && (o.tierSetup?.ranks === id || o.planSetup?.roster === id || o.planSetup?.classes === id
    || (o.planSetup?.slots ?? []).some((x) => x.from === id)));

/** Why a Block can't change its type now, in a Builder's words, or null when it can. */
export function retypeProblem(block: Pick<Block, 'id' | 'type' | 'title' | 'entries'> & Partial<Pick<Block, 'look'>>, blocks: Pick<Block, 'id' | 'tierSetup' | 'planSetup'>[]): string | null {
  if (!RETYPE_FROM.includes(block.type)) return "A Tier list's or Planner's type can't be changed.";
  if (block.look === 'map') return 'A map Block keeps its type: Places on a map are their own kind of Block.';
  if (block.entries.length) return `Only a Block with nothing in it yet can change its type, and ${block.title} has entries.`;
  return usedBy(block.id, blocks) ? `A Tier list or Planner uses ${block.title}, so its type can't change.` : null;
}

/** Blocks a Tier list can rank: ones with pieces of their own. */
export const RANKABLE: BlockType[] = ['characters', 'items', 'classes'];

/** Symbols to pick from for a new Page or Block (all drawn by BlockIcon). */
export const SYMBOLS = [
  'Users', 'Shield', 'Backpack', 'Swords', 'Sword', 'WandSparkles', 'BookOpen', 'ScrollText', 'Flag', 'Hourglass',
  'MapPin', 'Compass', 'Mountain', 'Castle', 'Trees', 'Store', 'Skull', 'Trophy', 'ClipboardList', 'Star',
  'Crown', 'Gem', 'KeyRound', 'Package', 'Sparkles', 'Flame', 'Moon', 'Sun', 'Heart', 'HeartPlus', 'Ghost',
  'Glasses', 'Shirt', 'HairBow', 'Table2',
];

/** Page keys the app's own routes use (src/app/g/[game]/: workshop, and plans, tiers, my-map and opengraph-image
 *  in (app)). A Page named one of these gets "-page" after it, or its address would open that route.
 *  ship_structure in 20270114000000_delete_blocks.sql keeps the same list. */
export const RESERVED_PAGE_KEYS = ['workshop', 'plans', 'tiers', 'credits', 'my-map', 'sheets', 'opengraph-image'];

/** A key from a name: lowercase words joined by dashes, as Page and Block keys are. */
export const keyFrom = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40);
