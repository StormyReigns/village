import type { Block, EntryContent, FieldDef, Route } from '../data/pages/types.ts';
import { DESCRIPTION, FROM, amountText, fieldsOf, linkItems, listItems, textOn } from './fields.ts';
import { holdStart, namedBy, type BlockLinks, type LinkRow, type LinkTarget } from './entry-links.ts';

// A Checklist's recipe look (docs/blocks/checklist.md, "Recipes", Build 83): entries that each need some things and give something
// (a habitat, a dish, a craft, a build), read off a picture grid without opening them. This is what each tile and card says, worked out
// from the Block's own fields. Plain and tested (recipes.test.ts).

/** What a field is on a recipe. */
export type RecipePart = 'number' | 'picture' | 'needs' | 'how' | 'gives';
export const RECIPE_PARTS: { part: RecipePart; name: string; hint: string }[] = [
  { part: 'number', name: 'Number', hint: 'On the picture’s corner, and what the list goes by' },
  { part: 'picture', name: 'Picture', hint: 'First on the tile, large on the card' },
  { part: 'needs', name: 'What it needs', hint: 'Small pieces that open their own cards' },
  { part: 'how', name: 'How to make it', hint: 'On the card only' },
  { part: 'gives', name: 'What it gives', hint: 'Who or what comes of it' },
];

type RecipeBlock = Pick<Block, 'type' | 'fields'>;

/** Whether a Checklist shows as recipes. The choice is kept on its description, the one field every Checklist has. */
export const isRecipes = (block: Partial<RecipeBlock>) => block.type === 'checklist' && Boolean(block.fields?.some((f) => f.key === DESCRIPTION && f.recipes));

/** The kinds of field each part can be. What it gives can also be an other side (what links here from another Block). */
const FITS: Record<RecipePart, FieldDef['kind'][]> = {
  number: ['number', 'text'], picture: ['picture'], needs: ['links', 'list', 'text', 'longtext'], how: ['longtext', 'text', 'list'], gives: ['links', 'list', 'text', 'longtext', 'tag'],
};
export const fitsPart = (f: FieldDef, part: RecipePart) => (f.key.startsWith(FROM) ? part === 'gives' : !f.off && !f.spoiler && FITS[part].includes(f.kind));

const NEEDS = /need|ingredient|material|require|place|made from|cost|parts?\b/i, GIVES = /give|reward|result|you get|who comes|effect|heals?\b|makes\b/i;

/** The fields that are each part: as Set up says, or guessed until it has said anything. `from`: the other sides that show here. */
export function recipeParts(block: RecipeBlock, from: string[] = []): Partial<Record<RecipePart, FieldDef>> {
  const own = fieldsOf(block).filter((f) => !f.off), placed = (block.fields ?? []).filter((f) => f.key.startsWith(FROM));
  const all = [...own, ...placed.filter((f) => !f.off)];
  if (all.some((f) => f.part)) return Object.fromEntries(RECIPE_PARTS.flatMap(({ part }) => { const f = all.find((x) => x.part === part && fitsPart(x, part)); return f ? [[part, f]] : []; }));
  const free = own.filter((f) => !f.spoiler), says = (f: FieldDef, re: RegExp) => re.test(`${f.key} ${f.label}`);
  const numbers = free.filter((f) => f.kind === 'number'), lists = free.filter((f) => f.kind === 'links' || f.kind === 'list');
  const needs = lists.find((f) => says(f, NEEDS)) ?? lists.find((f) => f.kind === 'links' && !says(f, GIVES)) ?? lists.find((f) => !says(f, GIVES));
  // One the builders haven't placed shows too, as it does at the end of a card.
  const away = placed.find((f) => !f.off) ?? from.filter((k) => !placed.some((f) => f.key === FROM + k)).map((k): FieldDef => ({ key: FROM + k, label: '', kind: 'links' }))[0];
  const gives = away ?? free.find((f) => f !== needs && f.key !== DESCRIPTION && ['links', 'list', 'text'].includes(f.kind) && says(f, GIVES));
  const how = free.find((f) => f.key !== DESCRIPTION && f.kind === 'longtext') ?? free.find((f) => f.key === DESCRIPTION);
  const out = { number: numbers.find((f) => f.tile) ?? numbers[0], picture: free.find((f) => f.kind === 'picture'), needs, how, gives };
  return Object.fromEntries(Object.entries(out).filter(([, f]) => f));
}

/** The fields with their parts said out loud, so later changes in Set up change only what's picked. */
export function withParts(fields: FieldDef[], parts: Partial<Record<RecipePart, string>>): FieldDef[] {
  return fields.map((f) => {
    const part = RECIPE_PARTS.find((p) => parts[p.part] === f.key)?.part, next = { ...f };
    delete next.part;
    return part ? { ...next, part } : next;
  });
}

/** One thing a recipe needs or gives. */
export interface RecipeThing {
  name: string;
  /** How many, when more than one: "×4" stands beside the name. */
  amount?: number;
  /** The rest of what's said about it ("at night"). */
  note: string;
  /** The entry it is, when it's one. */
  row?: LinkRow;
  /** That entry as "block.entry". */
  at?: string;
  /** The mark "I have it" sets on it, where it can be marked. */
  hold?: string;
  /** Its Page's color. */
  tint?: string;
}
export interface Recipe {
  number: string;
  /** The picture field's text, or ''. */
  picture: string;
  needs: RecipeThing[];
  gives: RecipeThing[];
  /** Things it gives on other routes than the one picked. */
  elsewhere: number;
}

/** "× 4", "4" or "4: any color" as a number and the rest. */
function amountOf(note: string): Pick<RecipeThing, 'amount' | 'note'> {
  const m = /^× (\d+)(?:, (.*))?$/.exec(amountText(note));
  if (!m) return { note };
  return { ...(Number(m[1]) > 1 ? { amount: Number(m[1]) } : {}), note: m[2] ?? '' };
}

/** An entry by its name, looked up instead of searched for: a list of 275 asks a thousand times. */
const finders = new WeakMap<LinkRow[], Map<string, LinkRow>>();
function rowIn(target: Pick<LinkTarget, 'rows'>, words: string) {
  let map = finders.get(target.rows);
  if (!map) { map = new Map(); for (const r of target.rows) { const k = r.name.trim().toLowerCase(); if (!map.has(k)) map.set(k, r); } finders.set(target.rows, map); }
  const name = namedBy(words, (n) => map.has(n));
  return name === undefined ? undefined : map.get(name);
}

/** What holding a piece needs to know of its entry. */
export const pieceOf = (block: string, row: LinkRow, start?: string): Pick<RecipeThing, 'at' | 'hold'> => (row.id ? { at: `${block}.${row.id}`, ...(start ? { hold: start + row.id } : {}) } : {});
const onRoute = (r: Pick<LinkRow, 'routes'>, route: Route | 'all') => route === 'all' || !r.routes?.length || r.routes.includes(route);
function thingsIn(e: EntryContent, f: FieldDef | undefined, links: BlockLinks, route: Route | 'all'): RecipeThing[] {
  if (!f) return [];
  const text = textOn(e, f, route);
  if (f.kind !== 'links' && f.kind !== 'list') return text ? [{ name: text.split('\n').map((l) => l.trim()).filter(Boolean).join(' · '), note: '' }] : [];
  const target = f.kind === 'links' ? links.targets[f.to ?? ''] : undefined;
  const start = target && holdStart(target.type === 'items' ? `got:${f.to}.` : target.tick);
  return (f.kind === 'links' ? linkItems(text) : listItems(text).flatMap((i) => linkItems(`${i.name}${i.note ? `: ${i.note}` : ''}`))).map((i) => {
    const row = target && rowIn(target, i.name);
    return { name: i.name, ...amountOf(i.note), ...(target ? { tint: target.tint } : {}), ...(row ? { row, ...pieceOf(f.to ?? '', row, start) } : {}) };
  });
}

/** What one entry says on its tile. `links`: what its Block's links point at, and what links to it. */
export function recipeOf(e: EntryContent, block: RecipeBlock & Pick<Block, 'id'>, parts: Partial<Record<RecipePart, FieldDef>>, links: BlockLinks, route: Route | 'all' = 'all'): Recipe {
  const g = parts.gives, inc = g?.key.startsWith(FROM) ? links.incoming[block.id]?.find((x) => FROM + x.key === g.key) : undefined;
  const all = inc?.byName[e.name.trim().toLowerCase()] ?? [], here = all.filter((r) => onRoute(r, route)), start = holdStart(inc?.tick);
  return {
    number: parts.number ? textOn(e, parts.number, route).split('\n')[0].replace(/^(no\.?|#)\s*/i, '') : '',
    picture: parts.picture ? textOn(e, parts.picture, route) : '',
    needs: thingsIn(e, parts.needs, links, route),
    gives: inc ? here.map((row) => ({ name: row.name, ...amountOf(row.note), row, tint: inc.tint, ...pieceOf(inc.key.split('.')[0], row, start) })) : g && !g.key.startsWith(FROM) ? thingsIn(e, g, links, route) : [],
    elsewhere: all.length - here.length,
  };
}

/** The other sides that show on a Block, by key, for recipeParts. */
export const sidesOf = (block: Pick<Block, 'id'>, links: Pick<BlockLinks, 'incoming'>) => (links.incoming[block.id] ?? []).map((x) => x.key);

/**
 * What the player has of what it needs, or null while nothing of it is marked. A mark says "I have it", never how many, so where an
 * amount matters nothing here says it's enough: with every kind marked it's "some of each".
 */
export function haveLine(needs: RecipeThing[], has: (key: string) => boolean): { text: string; all: boolean } | null {
  const got = needs.filter((n) => n.hold && has(n.hold)).length;
  if (!got) return null;
  if (got < needs.length) return { text: `You have ${got} of ${needs.length}`, all: false };
  if (needs.some((n) => n.amount)) return { text: needs.length > 1 ? 'You have some of each' : 'You have some', all: false };
  return { text: 'You have it all', all: true };
}

/** A thing as words: "Tall Grass ×4". */
export const thingText = (t: RecipeThing) => t.name + (t.amount ? ` ×${t.amount}` : '');
/** The first few as one line, and how many more. */
export const thingsLine = (things: RecipeThing[], most = 3) => things.slice(0, most).map(thingText).join(', ') + (things.length > most ? ` +${things.length - most}` : '');

/** A search that asks for a number: "12", "#12", "No. 12". */
export function numberAsked(query: string): number | null {
  const m = /^(?:no\.?|nr\.?|number|#)?\s*(\d{1,6})$/i.exec(query.trim());
  return m ? Number(m[1]) : null;
}
/** Whether an entry has that number. "No. 012" is 12. */
export function hasNumber(e: EntryContent, f: FieldDef | undefined, n: number) {
  const m = f && /^(?:no\.?|#)?\s*0*(\d+)$/i.exec(textOn(e, f).split('\n')[0].trim());
  return Boolean(m && Number(m[1]) === n);
}
