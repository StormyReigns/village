// The fields of a Characters, Items or Classes Block: the common ones builders start from, the kinds
// a builder can add, where each value lives on an entry, and the "John Doe" sample the
// builder's preview fills in. See FieldDef in src/data/pages/types.ts.

import type { Block, BlockType, Choice, EntryContent, FieldDef, FieldKind, Route, Section, StatDef } from '@/data/pages/types';
import { SAMPLE_PICTURE, STEPS, TIP, WATCH_OUT, WRITEUP } from './guides.ts';
import { joinTags } from './tags.ts';

/** Fields whose values are the entry's own description and stats, not a section. */
export const DESCRIPTION = '@description';
export const STATS = '@stats';
/** The community's tier from a Tier list, as a big letter on the portrait (docs/blocks/tier-lists.md). */
export const TIER = '@tier';

/** The kinds a builder can pick for a field of their own, with a word on each. */
export const FIELD_KINDS: { kind: FieldKind; label: string; hint: string }[] = [
  { kind: 'text', label: 'Short text', hint: 'A word or two, like a voice actor' },
  { kind: 'number', label: 'Number', hint: 'Like a level or a price' },
  { kind: 'tag', label: 'Tag', hint: 'A pill under the name, and a filter. Give it a list of choices and builders pick from it' },
  { kind: 'place', label: 'Place', hint: 'Shown under the name with a pin' },
  { kind: 'when', label: 'When', hint: 'A chapter, date or time, with a clock' },
  { kind: 'list', label: 'List', hint: 'One per line. "Name: what it does" works' },
  { kind: 'links', label: 'Other characters', hint: 'Other characters, one per line: "Name: how they know them"' },
  { kind: 'longtext', label: 'Long text', hint: 'A few sentences' },
  { kind: 'picture', label: 'Picture', hint: 'A picture under its own heading, like a map or a screenshot: small, or as wide as the card' },
  { kind: 'yesno', label: 'Yes or no', hint: 'Shows as a pill when it is yes' },
  { kind: 'playable', label: 'Toggle', hint: 'One of two, like Playable or NPC: a green or red pill under the name, and a filter' },
  { kind: 'chart', label: 'Chart', hint: 'Numbers like stats or growths: a web by the portrait and boxes colored against the rest' },
];

/** The kinds as an Items Block offers them: links point at other items there. */
const ITEM_KINDS = FIELD_KINDS.map((k) => (k.kind === 'links' ? { ...k, label: 'Other items', hint: 'Other items, one per line: "Iron Ore: 3" for how many' } : k));

/** The kinds as a Guides Block offers them: no charts, links point at other guides, Steps and Write-up. */
const GUIDE_KINDS = [
  ...FIELD_KINDS.filter((k) => k.kind !== 'chart').map((k) => (k.kind === 'links' ? { ...k, label: 'Other guides', hint: 'Other guides, one per line: "Name: why"' } : k)),
  { kind: 'steps' as const, label: 'Steps', hint: 'Numbered steps, one per line. Any step can be a spoiler or have a picture' },
  { kind: 'writeup' as const, label: 'Write-up', hint: 'A short article: sections with a heading, a few paragraphs and a picture. Any section can be a spoiler' },
];

/** The kinds as a Classes Block offers them: links point at other classes there. */
const CLASS_KINDS = FIELD_KINDS.map((k) => (k.kind === 'links' ? { ...k, label: 'Other classes', hint: 'Other classes, one per line: "Name: why"' } : k));

/** The kinds a Checklist or Timeline offers: no charts, links or toggles (their rows and cards are short). */
const LIST_KINDS = FIELD_KINDS.filter((k) => !['chart', 'links', 'playable'].includes(k.kind));

export const kindsFor = (type?: BlockType) => (type === 'items' ? ITEM_KINDS : type === 'guide' ? GUIDE_KINDS : type === 'classes' ? CLASS_KINDS
  : type === 'checklist' || type === 'timeline' ? LIST_KINDS : FIELD_KINDS);
export const kindLabel = (k: FieldKind, type?: BlockType) => (k === 'tier' ? 'Community tier' : kindsFor(type).find((x) => x.kind === k)?.label ?? k);

/** Blocks whose entries are laid out by their fields (Characters, Items, Classes, Guides), not a Collection's fixed parts. */
export const byFields = (block: Pick<Block, 'type'>) => block.type === 'characters' || block.type === 'items' || block.type === 'classes' || block.type === 'guide';

/**
 * Checklists and Timelines keep their own look (a tick row, a chapter card), and a Set up can add fields to it
 * (docs/blocks/checklist.md, timeline.md). Until a Builder sets one up, they're exactly as before.
 */
export const listLook = (block: Pick<Block, 'type'>) => block.type === 'checklist' || block.type === 'timeline';
/** Blocks with a Set up for their fields. */
export const hasFieldSetup = (block: Pick<Block, 'type'>) => byFields(block) || listLook(block);
/** Entries asked for field by field in the entry form: a fields Block, or a Checklist or Timeline once set up. */
export const fieldForm = (block: Pick<Block, 'type' | 'fields'>) => byFields(block) || (listLook(block) && Boolean(block.fields?.some((f) => !f.key.startsWith(FROM))));

/** A Checklist's deadline: the section every Last chance already keeps it in, whatever Set up calls it. */
export const DEADLINE = 'Before';
/** How many fields a Checklist row shows beside the deadline; the rest show when it's tapped. */
export const ROW_MAX = 2;

/** A Checklist's or Timeline's own fields that show on its rows or cards (not its description or deadline). */
export const extraFields = (block: Pick<Block, 'fields' | 'type'>) => (block.fields?.length ? shownFields(block) : []).filter((f) => f.key !== DESCRIPTION && f.key !== DEADLINE);
/** The fields on a Checklist's rows: the ones put on the row in Set up, two at most. */
export const rowFields = (block: Pick<Block, 'fields' | 'type'>) => extraFields(block).filter((f) => f.tile && !f.spoiler && f.kind !== 'picture').slice(0, ROW_MAX);
/** The tag or place a Checklist is grouped by when nothing in it has a deadline. */
export const groupField = (block: Pick<Block, 'fields' | 'type'>) => extraFields(block).find((f) => f.group && (f.kind === 'tag' || f.kind === 'place'));

/** A Block's entries without its header cards (a Classes tier's card): what counts as its classes,
 *  characters or items for Compare, tier lists, spreadsheets, wiki links and suggestions. */
export const entriesOf = <E extends { header?: boolean }>(block: { entries: E[] }) => block.entries.filter((e) => !e.header);

/** "Playable or NPC": one of the common fields (not one builders add), a green or red pill. */
export const PLAYABLE = { yes: 'Playable', no: 'NPC' } as const;

/** A toggle's two choices: its own, else read from a name like "Day or night", else Yes / No.
 *  The common "Playable or NPC" field gives Playable and NPC. */
export function toggleOptions(f: Pick<FieldDef, 'options' | 'label'>): [string, string] {
  if (f.options?.[0] && f.options[1]) return f.options;
  const m = f.label.match(/^(.+?)\s+or\s+(.+)$/i);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return m ? [cap(m[1].trim()), cap(m[2].trim())] : ['Yes', 'No'];
}

/** A tag's list of choices, in order, without blanks or repeats. Empty: any value can be typed. */
export function choicesOf(f?: Pick<FieldDef, 'choices'>): Choice[] {
  const seen = new Set<string>();
  return (f?.choices ?? []).map((c) => ({ ...c, name: c.name.trim() })).filter((c) => {
    const k = c.name.toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** A choice's info, split into its short first line (a band's header) and the rest. */
export function aboutParts(about?: string): { short: string; more: string } {
  const lines = (about ?? '').split('\n');
  return { short: lines[0]?.trim() ?? '', more: lines.slice(1).join('\n').trim() };
}

/** Fields that hold pictures, so Set up asks how big they show (`full`). */
export const hasPictures = (f: Pick<FieldDef, 'kind'>) => f.kind === 'picture' || f.kind === 'steps' || f.kind === 'writeup';

/** Fields kept as an entry's category (so they can be filtered on), not as a section. */
export const isCategory = (f: FieldDef) => f.kind === 'tag' || f.kind === 'playable';

/** A chart's stats: the Block's own for its first chart, else the field's. */
export const chartDefs = (block: Pick<Block, 'stats'>, f: FieldDef): StatDef[] => (f.key === STATS ? block.stats ?? [] : f.stats ?? []);

/** Every stat of every chart that's switched on, in field order (for sorting and change lists). */
export const allStatDefs = (block: Pick<Block, 'fields' | 'stats'>) => shownFields(block).filter((f) => f.kind === 'chart').flatMap((f) => chartDefs(block, f));

/** The key a new stat gets in a chart: plain for the first chart, else after the field's key. */
export const statKeyFor = (f: FieldDef, slug: string) => (f.key === STATS ? slug : `${f.key}.${slug}`);

/** The common fields every new Characters Block starts with. Builders switch, rename and reorder them. */
export const COMMON_FIELDS: FieldDef[] = [
  { key: 'Playable', label: 'Playable or NPC', kind: 'playable', off: true },
  { key: TIER, label: 'Community tier', kind: 'tier' },
  { key: 'Age', label: 'Age', kind: 'text', beside: true },
  { key: 'Role or class', label: 'Role or class', kind: 'tag' },
  { key: 'Location', label: 'Location', kind: 'place' },
  { key: 'Time of arrival', label: 'Time of arrival', kind: 'when' },
  { key: STATS, label: 'Stats', kind: 'chart' },
  { key: 'Skills', label: 'Skills', kind: 'list' },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext' },
  { key: 'How to recruit', label: 'How to recruit', kind: 'longtext' },
  { key: 'Relationships', label: 'Relationships', kind: 'links' },
  { key: 'Likes and gifts', label: 'Likes and gifts', kind: 'list', off: true },
];

/** Items: what they're made from and what they upgrade to, kept under these keys so the
 *  other side ("Used to make", "Upgrades from") can be worked out. */
export const MADE_FROM = 'Made from';
export const UPGRADES_TO = 'Upgrades to';

/** The common fields every new Items Block starts with. Stats show as number boxes, no web. */
export const ITEM_FIELDS: FieldDef[] = [
  { key: 'Type', label: 'Type', kind: 'tag' },
  { key: TIER, label: 'Community tier', kind: 'tier', off: true },
  { key: 'Rank', label: 'Rank or rarity', kind: 'tag', off: true, tile: true },
  { key: 'Price', label: 'Price', kind: 'number', off: true, tile: true },
  { key: 'Sell price', label: 'Sell price', kind: 'number', off: true },
  { key: STATS, label: 'Stats', kind: 'chart', off: true, tile: true, noWeb: true },
  { key: 'What it does', label: 'What it does', kind: 'longtext' },
  { key: 'Where to get it', label: 'Where to get it', kind: 'list' },
  { key: MADE_FROM, label: 'Made from', kind: 'links' },
  { key: UPGRADES_TO, label: 'Upgrades to', kind: 'links', off: true },
  { key: 'Who can use it', label: 'Who can use it', kind: 'text', off: true },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext', off: true },
];

/** The common fields every Guides Block starts with (docs/blocks/guides.md). The starter order is
 *  the guide's: the answer, the warning, the body, the tip. The body is Steps or Write-up (a
 *  guide uses one; the writer picks it). The keys are the ones the guides already live use, so
 *  they keep their steps and tips. */
export const GUIDE_FIELDS: FieldDef[] = [
  { key: 'Kind', label: 'Kind', kind: 'tag', off: true },
  { key: 'Difficulty', label: 'Difficulty', kind: 'tag', off: true },
  { key: 'When', label: 'When', kind: 'when', off: true },
  { key: DESCRIPTION, label: 'In short', kind: 'longtext' },
  { key: WATCH_OUT, label: 'Watch out', kind: 'list' },
  { key: STEPS, label: 'Steps', kind: 'steps' },
  { key: WRITEUP, label: 'Write-up', kind: 'writeup' },
  { key: TIP, label: 'Tip', kind: 'longtext' },
  { key: 'What you get', label: 'What you get', kind: 'list', off: true },
];

/** Classes: the classes a class leads to (a promotion, a job, a spec, a subclass). The other side,
 *  "Comes from", is worked out from it (src/lib/classes.ts). */
export const LEADS_TO = 'Leads to';

/**
 * The common fields every new Classes Block starts with (docs/blocks/classes.md), named for no game:
 * builders rename them (Fortune's Weave: Tier, Exam needs, How to unlock, Growth modifiers). The keys
 * are the ones Fortune's Weave's classes already use, so its entries keep their values. The first tag
 * is the bands (a tier, a role, a base class); a list of "Skill: Rank" lines, wherever it is, also
 * draws the path between classes. The chart shows numbers only, since class numbers often go below zero.
 */
export const CLASS_FIELDS: FieldDef[] = [
  { key: 'Tier', label: 'Tier or group', kind: 'tag' },
  { key: 'Role', label: 'Role', kind: 'tag', off: true },
  { key: TIER, label: 'Community tier', kind: 'tier', off: true },
  { key: STATS, label: 'Stats', kind: 'chart', noWeb: true },
  { key: 'Exam needs', label: 'Requirements', kind: 'list' },
  { key: LEADS_TO, label: 'Leads to', kind: 'links' },
  { key: 'How to unlock', label: 'How to get it', kind: 'longtext' },
  { key: 'Who can take it', label: 'Who can take it', kind: 'text' },
  { key: 'Skills', label: 'Skills and abilities', kind: 'list' },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext' },
];

/**
 * A Checklist's fields (docs/blocks/checklist.md): today's deadline and description, then starters a Builder
 * switches on. The deadline keeps the key every Last chance already uses, so it keeps its sorting and "Next up".
 */
export const CHECKLIST_FIELDS: FieldDef[] = [
  { key: DEADLINE, label: 'Deadline', kind: 'when' },
  { key: 'Where', label: 'Where', kind: 'place', off: true, tile: true },
  { key: 'How to get it', label: 'How to get it', kind: 'longtext', off: true },
  { key: 'Reward', label: 'Reward', kind: 'list', off: true },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext' },
];

/** What Add Block's "Recipes" starts with: a Checklist with the recipe look on (src/lib/recipes.ts), every part ready to fill. Builders
 *  point "What it needs" and "What it gives" at another Block in Set up, and then each thing is a piece that opens. */
export const RECIPE_FIELDS: FieldDef[] = [
  { key: 'No', label: 'No.', kind: 'number', tile: true, part: 'number' },
  { key: 'Picture', label: 'Picture', kind: 'picture', full: true, part: 'picture' },
  { key: 'Needs', label: 'What it needs', kind: 'list', part: 'needs' },
  { key: DESCRIPTION, label: 'How to make it', kind: 'longtext', part: 'how', recipes: true },
  { key: 'Gives', label: 'What it gives', kind: 'list', part: 'gives' },
];

/** A Timeline's fields (docs/blocks/timeline.md): today's description, then starters a Builder switches on. */
export const TIMELINE_FIELDS: FieldDef[] = [
  { key: 'When', label: 'When', kind: 'when', off: true },
  { key: 'Where', label: 'Where', kind: 'place', off: true },
  { key: 'Boss', label: 'Boss', kind: 'text', off: true },
  { key: 'You get', label: 'You get', kind: 'list', off: true },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext' },
];

/** The common fields for a Block type: Items, Classes and Guides have their own, Characters the set above. */
export const commonFor = (type?: BlockType) => (type === 'items' ? ITEM_FIELDS : type === 'classes' ? CLASS_FIELDS : type === 'guide' ? GUIDE_FIELDS
  : type === 'checklist' ? CHECKLIST_FIELDS : type === 'timeline' ? TIMELINE_FIELDS : COMMON_FIELDS);

/** A Block's own fields plus any common field it doesn't have yet (switched off), so a Block
 *  set up before a common field existed can still switch it on. The community tier is the one
 *  exception: missing, it keeps its default (on for Characters, off for Items), as showsTier does. */
export const withCommon = (fields: FieldDef[], type?: BlockType) => [...fields, ...commonFor(type).filter((c) => !fields.some((f) => sameField(f, c))).map((c) => ({ ...c, off: c.key === TIER ? c.off : true }))];

/** Whether the Block's cards show the community tier: as set up, else on for Characters and off for Items. */
export function showsTier(block: Pick<Block, 'fields'> & Partial<Pick<Block, 'type'>>) {
  const f = fieldsOf(block).find((x) => x.key === TIER);
  return f ? !f.off : block.type === 'characters';
}

/** The same common field, even if a Block keeps it under another key ('Recruit' for How to recruit). */
const sameField = (f: FieldDef, c: FieldDef) => f.key === c.key || f.label.toLowerCase() === c.label.toLowerCase();

/** A Block's fields, or the common ones for its type if it hasn't set any. */
export const fieldsOf = (block: Pick<Block, 'fields'> & Partial<Pick<Block, 'type'>>) => {
  const own = (block.fields ?? []).filter((f) => !f.key.startsWith(FROM));
  return own.length ? own : commonFor(block.type);
};

/** Where a Block keeps the spot (and on or off) of an other side shown on its cards from a links field
 *  in another Block: a row in its fields keyed "@from:<block>.<field key>" (docs/blocks/entry-links.md).
 *  Not a field of its own, so fieldsOf leaves these out; `placedFrom` in src/lib/entry-links.ts reads them. */
export const FROM = '@from:';

/** Fields that are switched on. */
export const shownFields = (block: Pick<Block, 'fields'> & Partial<Pick<Block, 'type'>>) => fieldsOf(block).filter((f) => !f.off);

/** The most a tile holds, so tiles stay small and even. */
export const TILE_MAX = 3;
/** Kinds that fit on a tile: long text, lists and links don't. */
export const canTile = (f: FieldDef) => !['longtext', 'list', 'links', 'steps', 'writeup', 'tier', 'picture'].includes(f.kind) && f.key !== DESCRIPTION;
/** What an item's tile shows, in the builders' order. */
export const tileFields = (block: Pick<Block, 'fields'> & Partial<Pick<Block, 'type'>>) => shownFields(block).filter((f) => f.tile && canTile(f)).slice(0, TILE_MAX);

/** A links note that's just a number is an amount: "3" reads "× 3". */
export const amountText = (note: string) => (/^\d+$/.test(note.trim()) ? `× ${note.trim()}` : note);

/** Where on the card a field goes. */
export type Spot = 'beside' | 'tags' | 'meta' | 'chart' | 'body' | 'section' | 'portrait';
export function spotOf(f: FieldDef): Spot {
  // Short text and numbers sit small beside the name, like Age.
  if (f.beside || f.kind === 'text' || f.kind === 'number') return 'beside';
  if (f.key === DESCRIPTION) return 'body';
  // The community tier sits on the portrait, drawn by the card itself (no value on the entry).
  if (f.kind === 'tier') return 'portrait';
  return ({ tag: 'tags', yesno: 'tags', playable: 'tags', place: 'meta', when: 'meta', chart: 'chart' } as Partial<Record<FieldKind, Spot>>)[f.kind] ?? 'section';
}

/** A value beside the name: "Age 34" for ages and numbers, else just the value. */
export const besideText = (f: FieldDef, v: string) => (/\bage\b/i.test(f.label) || f.kind === 'number' ? `${f.label} ${v}` : v);

/** A field's value on an entry: its text everywhere, and any route-specific texts. */
export interface FieldValue { text?: string; byRoute: [Route, string][] }

export function valueOf(entry: EntryContent, f: FieldDef): FieldValue {
  if (f.key === DESCRIPTION) return { text: entry.description?.trim() || undefined, byRoute: [] };
  if (isCategory(f)) return { text: entry.categories[f.key]?.trim() || undefined, byRoute: [] };
  const text = entry.sections.find((s) => s.label === f.key)?.text.trim() || undefined;
  const byRoute = Object.entries(entry.perRoute ?? {}).flatMap(([r, ss]) => {
    const t = (ss as Section[]).find((s) => s.label === f.key)?.text.trim();
    return t ? [[r as Route, t] as [Route, string]] : [];
  });
  return { text, byRoute };
}

/** A field's value for the player's route: their route's own, else the shared one. */
export function textOn(entry: EntryContent, f: FieldDef, route: Route | 'all' = 'all') {
  const v = valueOf(entry, f);
  return (route !== 'all' ? v.byRoute.find(([r]) => r === route)?.[1] : undefined) ?? v.text ?? '';
}

/** Whether an entry has anything for this field (the chart counts its numbers). */
export function hasValue(entry: EntryContent, f: FieldDef) {
  if (f.kind === 'chart') {
    // The first chart's stats have plain keys; another chart's start with its key and a dot.
    const mine = (k: string) => (f.key === STATS ? !k.includes('.') : k.startsWith(`${f.key}.`));
    return Object.keys(entry.stats ?? {}).some(mine);
  }
  const v = valueOf(entry, f);
  return Boolean(v.text || v.byRoute.length);
}

/** Where a "Name: note" line splits: its first colon that isn't in a time ("5:00") or a ratio. -1 when it's all name. */
export function colonAt(line: string) {
  let at = line.indexOf(':');
  while (at > 0 && /^\d:\d/.test(line.slice(at - 1))) at = line.indexOf(':', at + 1);
  return at;
}

/** "Name: what it does" lines, split for showing. Lines without a colon are just a name. */
export function listItems(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const at = colonAt(l);
    return at > 0 ? { name: l.slice(0, at).trim(), note: l.slice(at + 1).trim() } : { name: l, note: '' };
  });
}

/** A links field's lines. As listItems, and a how-many written on the name is its note: "Lantern ×2" is a Lantern, "× 2".
 *  Only the × sign, so a name that ends in an x and a number stays whole. */
export function linkItems(text: string) {
  return listItems(text).map((i) => {
    const m = /^(.+?)\s*×\s*(\d+)$/.exec(i.name);
    return m ? { name: m[1], note: `× ${m[2]}${i.note ? `, ${i.note}` : ''}` } : i;
  });
}

/** Made-up values for an Items Block's sample, for its common fields. */
const ITEM_SAMPLE: Partial<Record<string, string>> = {
  Type: 'Material', Rank: 'B', Price: '1200', 'Sell price': '600', 'What it does': 'What the item does, in a sentence or two.',
  'Where to get it': 'Some town: Sold at the market\nOld mine: In a chest', [MADE_FROM]: 'Iron Ore: 3\nOak Log: 1', [UPGRADES_TO]: 'Sample item +1', 'Who can use it': 'Anyone',
};

/** Made-up values for a Classes Block's sample, for its common fields. */
const CLASS_SAMPLE: Partial<Record<string, string>> = {
  Tier: 'Advanced', Role: 'Damage', 'Exam needs': 'Level: 30\nSwords: B', [LEADS_TO]: 'Next class: at level 40',
  'How to unlock': 'Finish a quest in Chapter 9.', 'Who can take it': 'Anyone', Skills: 'Skill name: What it does.\nAnother skill',
};

/** Made-up values for a Checklist's and a Timeline's sample, for their starter fields. */
const CHECKLIST_SAMPLE: Partial<Record<string, string>> = {
  [DEADLINE]: 'Before you leave the old mine', Where: 'Old mine, lower floor', 'How to get it': 'Break the cracked wall with a bomb.', Reward: 'A silver token',
};
/** The same for a Checklist that shows as recipes. */
const RECIPE_SAMPLE: Partial<Record<NonNullable<FieldDef['part']>, string>> = { needs: 'Oak log ×3\nStone: from the river\nLantern', how: 'Place them in a ring, with the lantern in the middle.', gives: 'A warm camp' };
const TIMELINE_SAMPLE: Partial<Record<string, string>> = {
  When: 'After the festival', Where: 'Old mine', Boss: 'Cave Troll', 'You get': 'Lantern\nMine key',
};

/** Made-up values for the builder's preview, one per kind. */
const SAMPLE: Record<FieldKind, string> = {
  text: 'Sample', number: '12', tag: 'Tag', place: 'Some town', when: 'Chapter 3', chart: '',
  list: 'Skill name: What it does.', links: 'Jane Doe: Friend', longtext: 'A sentence or two goes here.', yesno: 'Yes', playable: PLAYABLE.yes,
  steps: 'The first thing to do\nThe next thing to do\n||A step that gives something away||',
  tier: '', picture: SAMPLE_PICTURE,
  writeup: 'A few words to start.\n## A heading\nA paragraph or two under it.\n## Late game\n[spoiler]\nA part that gives something away.',
};

/** Made-up values for a Guides Block's sample, for its common fields. */
const GUIDE_SAMPLE: Partial<Record<string, string>> = {
  Kind: 'Beat a fight', Difficulty: 'Hard', When: 'Chapter 3', [WATCH_OUT]: "Keep your healer out of the archers' reach",
  [STEPS]: 'Move your fastest unit to the bridge\nKill the two archers on the walls first\n||The boss never leaves the throne, so heal up before you attack||',
  [TIP]: 'A tip that helps, in a sentence or two.', 'What you get': 'Silver Sword\n500 gold',
  // A guide has one body; the sample shows Steps, and the Write-up example shows the other.
  [WRITEUP]: '',
};

/**
 * "John Doe": a sample character with every switched-on field filled in, so builders see
 * the card their choices make before anyone adds a real one.
 */
export function johnDoe(block: Pick<Block, 'fields' | 'stats'> & Partial<Pick<Block, 'type'>>): EntryContent {
  const sections: Section[] = [];
  const categories: Record<string, string> = {};
  let description: string | undefined;
  // An Items Block's sample is an item, with item-like values for its common fields.
  const item = block.type === 'items';
  // A Guides Block's sample is a guide, and a Classes Block's a class.
  const guide = block.type === 'guide';
  const klass = block.type === 'classes';
  // A Checklist's sample is something to tick off, and a Timeline's a chapter.
  const check = block.type === 'checklist';
  const story = block.type === 'timeline';
  for (const f of shownFields(block)) {
    if (f.kind === 'chart' || f.kind === 'tier') continue;
    if (f.key === DESCRIPTION) {
      description = guide ? 'Bring two archers and take out the healers first. The boss never moves, so you can rest before the last push.'
        : item ? 'A line or two of flavor or extra notes goes here.' : klass ? 'What the class is good at, in a line or two.'
        : check ? (f.part === 'how' ? RECIPE_SAMPLE.how : 'Behind the cracked wall on the lower floor.') : story ? 'The mine has gone quiet, and the town wants to know why. A line or two about this part goes here.'
        : 'A few lines about who they are and why you would bring them along go here.';
      continue;
    }
    const v = (check && f.part && f.kind !== 'number' && f.kind !== 'picture' ? RECIPE_SAMPLE[f.part] : item ? ITEM_SAMPLE[f.key] : guide ? GUIDE_SAMPLE[f.key] : klass ? CLASS_SAMPLE[f.key] : check ? CHECKLIST_SAMPLE[f.key] : story ? TIMELINE_SAMPLE[f.key] : undefined) ?? (/\bage\b/i.test(f.label) ? '30' : f.kind === 'tag' ? f.label : f.kind === 'playable' ? toggleOptions(f)[0]
      : item && f.kind === 'links' ? 'Sample part: 2' : SAMPLE[f.kind]);
    // A tag that holds several shows two, so builders see how it will look.
    const two = choicesOf(f).slice(0, 2).map((c) => c.name);
    if (f.kind === 'tag' && f.many) categories[f.key] = joinTags(two.length > 1 ? two : [f.label, 'Another']);
    else if (isCategory(f)) categories[f.key] = v;
    else sections.push({ label: f.key, text: v });
  }
  const defs = shownFields(block).filter((f) => f.kind === 'chart').flatMap((f) => chartDefs(block, f));
  // A class's numbers are modifiers, so some are below zero.
  const stats = defs.length ? Object.fromEntries(defs.map((d, i) => [d.key, klass ? ((i * 7) % 6) * 5 - 5 : 8 + ((i * 7) % 13)])) : undefined;
  return { name: item ? 'Sample item' : guide ? 'Beat the bridge fort' : klass ? 'Sample class' : check ? (shownFields(block).some((f) => f.recipes) ? 'Campfire' : 'Silver token') : story ? 'Chapter 3: The old mine' : 'John Doe', description, sections, categories, stats, ...(story ? { order: 3 } : {}) };
}
