// The game app's shape: Pages (topics) made of Blocks (preset types) holding Entries.
// See "Game app" in CLAUDE.md. Starter content lives in files for now; it moves to the
// database when Builders start editing it.

import type { Route } from '@/data/content/types';
import type { TierSetup } from '@/lib/tiers';
import type { PlanSetup } from '@/lib/planner';

export type { Route };

/** A Page's color, from a fixed set. */
export type Tint = 'leaf' | 'sky' | 'berry' | 'sun' | 'plum' | 'teal' | 'indigo' | 'slate';

/** How a Collection shows its entries: portrait cards, inventory slots, a list, a map of
 *  region tiles (grouped by the Block's first filter, e.g. Region), or a table of its
 *  stats colored as a heatmap. */
export type Look = 'portraits' | 'slots' | 'rows' | 'map' | 'table';

/** A number every entry in a Block can have, like a weapon's Might. */
export interface StatDef {
  key: string;
  label: string;
  /** Which way is good, so colors and rankings point the right way (Weight: lower is better). */
  better: 'high' | 'low';
  /** Items: one of the two or three numbers shown on every row (docs/blocks/items.md). None marked: the first three. */
  headline?: boolean;
}

/** The preset Block types. New ones come from community requests. */
export type BlockType = 'collection' | 'guide' | 'checklist' | 'timeline' | 'characters' | 'items' | 'tierlist' | 'classes' | 'planner';

/**
 * What kind of thing a field holds, which decides how it's typed in and shown:
 * short text, a number, a tag (a pill, and something to filter by), a place or a time
 * (the line under the name), a stats chart, a list (one item per line, "Name: what it
 * does"), links to other entries in the Block, long text, yes/no, or a guide's steps (one per
 * line, each can be a spoiler or carry a picture) or a write-up (sections with a heading, words and
 * a picture). Those two are offered in Guides Blocks only. A picture is one upload, kept as a mark (src/lib/guides.ts).
 */
export type FieldKind = 'text' | 'number' | 'tag' | 'place' | 'when' | 'chart' | 'list' | 'links' | 'longtext' | 'yesno' | 'playable' | 'steps' | 'writeup' | 'tier' | 'picture';

/**
 * One field of a Characters, Items or Guides Block, as its builders set it up. Every field is optional on
 * every entry; empty ones don't show.
 */
export interface FieldDef {
  /** Where the value is kept on each entry: the section label (or category name) it uses.
   *  It never changes, so renaming a field keeps every entry's value. */
  key: string;
  /** What players see. */
  label: string;
  kind: FieldKind;
  /** Switched off: kept, but not shown or asked for. */
  off?: boolean;
  /** Hidden until the player taps it, like a late recruit's arrival. */
  spoiler?: boolean;
  /** Pictures (a Picture field, and the ones in a guide's Steps or Write-up): as wide as the card, whole. Missing: small. */
  full?: boolean;
  /** Small, beside the name (like Age) instead of in its usual place. */
  beside?: boolean;
  /** A chart's own stats (Base stats, Growths...). The Block's first chart (key "@stats")
   *  uses the Block's `stats` instead. Each stat's key starts with the field's key and a
   *  dot, so every chart's numbers sit side by side in an entry's `stats`. */
  stats?: StatDef[];
  /** Charts: leave out the web by the portrait, or the row of number boxes. */
  noWeb?: boolean;
  noNumbers?: boolean;
  /** Toggles: the two choices, the first shown green and the second red (Playable or NPC). */
  options?: [string, string];
  /** Tags: the list builders pick from (Beginner, Specialty, Advanced...), in order, each with
   *  optional info. On a Classes Block the band tag's choices are the ladder's bands, and their
   *  info heads each band (what the tier takes). Missing: any value can be typed, as before. */
  choices?: Choice[];
  /** Tags: an entry can have more than one (a Pokémon's two specialties), kept one per line (src/lib/tags.ts). */
  many?: boolean;
  /** Items: shown on the item's tile as well as in its full view (three at most). Retired with the tiles
   *  (2026-12-13): kept so older setups still read, but nothing shows it. */
  tile?: boolean;
  /** A list field whose lines are symbol ids from the game's set (src/lib/symbol-library.ts), picked, never typed. */
  symbols?: boolean;
  /** "Where to get it": the kinds of source its lines start with ("Shop: Dagsion Armorer"), each with a glyph from
   *  SOURCE_GLYPHS. Missing: plain lines, as before. */
  sources?: { name: string; symbol?: string }[];
  /** Items, on the Block's first tag (its categories): a category's look pinned by a builder. Missing: Auto, detailed
   *  when any item in it has a number, else simple (docs/blocks/items.md). */
  views?: Record<string, 'simple' | 'detailed'>;
  /** Checklists: a tag or place the list is grouped by when nothing in it has a deadline ("Deku Tree · 1 of
   *  3 left"). One field at most; a list with deadlines keeps deadline order (docs/blocks/checklist.md). */
  group?: boolean;
  /** Checklists, on the group field: show the list as a board of tiles always or never. Missing: when it holds
   *  more than 40 entries (docs/blocks/checklist.md, the board). */
  board?: 'always' | 'never';
  /** Checklists, on the group field: the board's word for a ticked thing ("built", "done"). Missing: "found". */
  ticked?: string;
  /** Checklists, on the description (the one field every one has): the list shows as recipes, a picture grid that says what each needs
   *  and gives (docs/blocks/checklist.md, "Recipes"; `isRecipes` in src/lib/recipes.ts). Its word for a ticked thing is `ticked` here. */
  recipes?: boolean;
  /** Recipes: which part of one this field is. Until any field has one, they're guessed (`recipeParts`). */
  part?: 'number' | 'picture' | 'needs' | 'how' | 'gives';
  /** Checklists, on the deadline: the list starts over every day or week, at an hour (0 to 23) and, weekly, a weekday (0 is
   *  Sunday), by the player's clock or, with `utc`, at one moment for everyone. Such a list has no deadlines and is never
   *  a board (docs/blocks/checklist.md, "A list that starts over"; `startsOver` in src/lib/starts-over.ts). */
  over?: { every: 'day' | 'week'; at: number; day?: number; utc?: boolean };
  /** Checklists, on an other side's row (`@from:`): count which of the entries linking here the player hasn't ticked yet,
   *  in these words ("to meet": "1 of 2 to meet"). Missing: not counted (docs/blocks/checklist.md, "Count who's left"). */
  left?: string;
  /** With `left`: the filter's name ("Brings someone new"). Missing: "Still some to meet". */
  leftChip?: string;
  /** Checklists: a tag counted at the top of the board, one meter per choice ("Gold Skulltula 47 / 100").
   *  One field at most. */
  count?: boolean;
  /** Checklists: players can filter the board by this tag, a chip per choice (docs/blocks/checklist.md). */
  filter?: boolean;
  /** Links: the Block it points at (a Block id in this game). Missing: the Block it's on, as every
   *  links field before 2026-11-12 (docs/blocks/entry-links.md). */
  to?: string;
  /** Links: what its other side is called on the entries it names ("Used to make" for Made from),
   *  worked out there. Missing: a default for a few keys (`backOf` in src/lib/entry-links.ts), else none. */
  back?: string;
  /** Tags: the pill says the field's name too ("Needs help from: Burn"), for a value that doesn't explain itself. */
  named?: boolean;
  /** Tags: tapping one on a card also shows the entries of another Block with the same value in a tag there (a Pokémon's
   *  favorite, and the items that count as it): that Block's id and its tag's key (docs/blocks/entry-links.md, "Tags that connect"). */
  shows?: { block: string; tag: string };
  /** Tags that hold several: the card lists the entries here that share the most of them, under this name ("Good
   *  housemates"), and only ones with the same value of the tag `same` when it's set (docs/blocks/entry-links.md,
   *  "Goes well with"). With `most`, players tick up to that many together, this one included, and see what suits them all. */
  pairs?: { label: string; same?: string; most?: number };
  /** Links inside its own Block: shown both ways under this one name (Alice lists Bob, so Bob's card
   *  shows Alice too), instead of an other side. Missing: on for Relationships (`bothOf`). */
  both?: boolean;
}

/** One choice in a tag's list: its name (the value entries keep), and optional info about it.
 *  The info's first line is the short version (a band's header shows it). */
export interface Choice {
  name: string; about?: string;
  /** A Checklist's counted tag (`count` on its field): what you get on the way, at how many found
   *  ("10: Adult's Wallet"), drawn as notches on the choice's meter (docs/blocks/checklist.md, the board). */
  rewards?: { at: number; what: string }[];
  /** A counted choice that comes in sets: every `every` found make one `makes` ("4 make a Heart"). */
  every?: number;
  makes?: string;
  /** A Checklist filter tag: the other choices this one also counts as when a player filters ("Either age" counts
   *  as Child and Adult). A choice that counts as others gets no chip of its own. */
  also?: string[];
  /** A counted choice's symbol on the board's counter; on Items, the symbol of everything with it (src/lib/tag-symbols.ts).
   *  A name from SYMBOLS in src/lib/block-types.ts. */
  symbol?: string;
}

/** A "+" section on an entry: a label the Builder chose, and its text. Lines become a list. */
export interface Section { label: string; text: string }

export interface Entry {
  id: string;
  name: string;
  /** A picture, once uploads exist. Until then the tile shows initials. */
  icon?: string;
  /** How the picture sits in its shape: focal point, zoom, turn and fit, kept beside the original
   *  (src/lib/framing.ts). None: centered, filling the shape. */
  iconFrame?: import('../../lib/framing.ts').Frame;
  description?: string;
  sections: Section[];
  /** Filter values, keyed by the Block's filter names, e.g. { Group: 'Fiery Mane' }. */
  categories: Record<string, string>;
  /** Routes it appears on. Missing or empty means every route. */
  routes?: Route[];
  /** Sections that only show for one route, e.g. how to recruit someone as Theodora. */
  perRoute?: Partial<Record<Route, Section[]>>;
  /** A short key fact shown on the tile or row, like "Lv 12". */
  stat?: string;
  /** Numbers for the Block's stats, keyed by StatDef.key: { might: 14, hit: 70 }. */
  stats?: Record<string, number>;
  /** Timeline position. On a header card, its band's place (Classes: 1 is the top tier). */
  order?: number;
  /** A band's header card rather than an entry of its own: a Classes tier's card, saying what the
   *  tier takes (docs/blocks/classes.md). Kept out of everything that counts entries as classes
   *  (Compare, tier lists, spreadsheets, wiki links, suggestions): use `entriesOf` in src/lib/fields.ts. */
  header?: boolean;
  /** A place on a Block with a map picture: where its pin sits, in percent across (x) and down
   *  (y) the picture, and which map when the Block has several. Part of the content, so a pin is a Draft like any edit. The database
   *  doesn't check it: read it with `spotOf` in src/lib/world-map.ts. */
  spot?: PinSpot;
  spoiler?: boolean;
  flag?: 'unconfirmed' | 'disputed';
  source?: string;
  /** Its page on the game's wiki when the wiki names it differently ("Maria (Fortune's Weave)"), or
   *  false for no wiki link. A page name, never an address (docs/blocks/wiki-links.md). Draft content
   *  isn't checked by the database: read it with `wikiFixOf` in src/lib/wiki.ts. */
  wiki?: string | false;
  /** A guide's own videos, in the writer's order (docs/blocks/videos.md, "On a guide"). When it's published the database makes
   *  them the guide's videos. Draft content isn't checked: read it with `cleanOwn` in src/lib/videos.ts. */
  videos?: { id: string; start: number }[];
  /** Where it lives in the database: the entry and its Stable revision. Drafts edit these. */
  ref?: { card: string; revision: number;
    /** When that revision went live (its Stable pointer moved): the share card's "Updated" date. */
    at?: string };
}

/** A Block's map picture (docs/blocks/world.md): a path in the map-pictures bucket (never a web
 *  address), its size in pixels, and who to credit ("Map: Game8"). Moderators write it directly,
 *  so read it with `mapOf` in src/lib/world-map.ts, which checks it. */
export interface BlockMap { picture: string; w: number; h: number; credit?: string;
  /** Its name in the row of maps, when its Block has several. The first may have none: it goes by its Block's. */
  name?: string;
  /** A map photographed at a slant, made flat (docs/blocks/world.md, "Straightening, labels and zones").
   *  Straightening comes first, then the framing. */
  straight?: MapStraight;
  /** How the picture is framed (docs/blocks/world.md, "Framing the map"): the part shown, in percent of
   *  the picture (the straightened copy when there is one), and a quarter turn. Nothing is ever cut, and
   *  pins stay where they are on the picture. */
  crop?: MapCrop;
  /** Words written on the map: region names, landmarks, notes. */
  labels?: MapLabel[];
  /** How the pins look on this map: their color and size (yellow and medium when unset). */
  pinStyle?: MapPinStyle;
  /** Named areas drawn on the map. */
  zones?: MapZone[];
}

/** The part of a map picture that shows, in percent of the picture (x, y: its top-left corner),
 *  turned clockwise by `turn` degrees. Read it with `cleanCrop` in src/lib/world-map.ts. */
export interface MapCrop { x: number; y: number; w: number; h: number; turn?: 90 | 180 | 270 }

/** A spot on a map, in percent across and down the original upload. Pins, labels and zones all use it, so
 *  straightening, trimming and turning the map never moves them off their places. */
export interface MapSpot { x: number; y: number }
/** Where an entry's pin is: a spot, and which of its Block's maps it's on (none: the first). */
export interface PinSpot extends MapSpot { map?: string }

/** Straightening: where the map's own four corners are on the original upload (top left, top right,
 *  bottom right, bottom left), and the flat copy made from them, kept beside the untouched original. */
export interface MapStraight { corners: [MapSpot, MapSpot, MapSpot, MapSpot]; picture: string; w: number; h: number }

/** A color on a map (labels, zones, pins): a fixed palette, the same in every skin, since the map picture
 *  doesn't change with the skin. The old names (the Page colors, ink, paper) are still read, as their nearest
 *  new color (`colorOf` in src/lib/world-map.ts). */
export type MapColor = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink' | 'brown' | 'gray' | 'black' | 'white';

/** The pins on a map: their color (the edge and symbol follow it, dark on light colors) and size. */
export interface MapPinStyle { color?: MapColor; size?: 's' | 'm' | 'l' }

/** Words at a spot. `angle` in degrees, as it reads on screen. Its font and effect are its own, never the skin's,
 *  so a label looks the same to every player. */
export interface MapLabel {
  id: string; text: string; x: number; y: number; size: 'xs' | 's' | 'm' | 'l' | 'xl'; angle?: number; color?: MapColor;
  font?: 'clean' | 'classic' | 'fantasy' | 'pixel'; effect?: 'outline' | 'shadow' | 'glow' | 'none'; caps?: boolean;
}

/** A named area: its outline's points, a color, and optionally an entry it's about (a region's page). */
export interface MapZone { id: string; name: string; points: MapSpot[]; color?: MapColor; link?: MapLink }
export interface MapLink { page: string; block: string; entry: string }

/** What a Draft proposes for an entry: everything except its address. */
export type EntryContent = Omit<Entry, 'id' | 'ref'>;

export interface Block {
  id: string;
  type: BlockType;
  title: string;
  icon: string;
  /** Collection only: how entries are shown. */
  look?: Look;
  /** Collection only: what the entries' stat means when it's a number, e.g. "Level". Adds a sort. */
  statName?: string;
  /** Collection only: the numbers each entry has, shown as a heatmap by the "table" look. */
  stats?: StatDef[];
  /** Collection only: a symbol (icon name) for each value of the first filter, shown in
   *  entries' pieces instead of initials, e.g. { 'Fiery Mane': 'Flame' }. */
  symbols?: Record<string, string>;
  /** A sentence under the title saying what's here. */
  intro?: string;
  /** Category names players can filter by (Collection only). */
  filters?: string[];
  /** Characters, Items and Classes: the fields each entry can have, in the order they show. The name,
   *  description and stats chart use the entry's own name, description and stats. */
  fields?: FieldDef[];
  /** Entries change with the player's route, so the page shows a route switcher. */
  byRoute?: boolean;
  /** Tier list only: which Block on this Page it ranks, its tiers, and optional limits
   *  (docs/blocks/tier-lists.md). A Tier list has no entries of its own. */
  tierSetup?: TierSetup;
  /** Planner only: which Characters Block a party comes from, and its size (docs/blocks/planner.md).
   *  A Planner has no entries of its own: it holds each player's plan. */
  planSetup?: PlanSetup;
  /** Places (a "map" Collection): the picture its pins sit on, set by moderators. */
  map?: BlockMap;
  /** Its maps after the first (docs/blocks/world.md, "Several maps"), each with an id that never changes. Read them with `mapsOf`. */
  maps?: (BlockMap & { id: string })[];
  /** The view it opens in (src/lib/block-views.ts), chosen in Set up. Unset: the Block picks. */
  defaultView?: string;
  entries: Entry[];
}

export interface Page {
  id: string;
  title: string;
  /** A one-word name for tight spaces, like the phone's bottom bar. */
  short: string;
  icon: string;
  tint: Tint;
  blurb: string;
  blocks: Block[];
}
