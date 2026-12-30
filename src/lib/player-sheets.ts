// Sheets (docs/blocks/planner.md, "Sheets"): a player's own table of one Block's entries. The rows are entries they picked, the columns
// are that Block's own fields, read from the app as it is now, and the player adds columns of their own: sets of chips, never free text.
// A sheet keeps only which entries, their chips, and how it's laid out. What an entry says is never copied into it.

import type { Block, EntryContent, FieldDef, Page, Tint } from '@/data/pages/types';
import { entryHref as addressOf } from './chat-target.ts';
import { chartDefs, colonAt, DESCRIPTION, FROM, isCategory, linkItems, shownFields, STATS, valueOf } from './fields.ts';
import { isSheets } from './planner.ts';
import { tagsOf, tagValues } from './tags.ts';

/** The database's own ceilings (20270112000000_sheets.sql). */
export const MAX_ROWS = 500, MAX_OWN = 12, MAX_CHIPS = 40, TITLE_MAX = 60, COLUMN_MAX = 40, CHIP_MAX = 30;
export const SHEETS_PATH = 'sheets';
export const sharedSheetPath = (game: string, id: string) => `/g/${game}/${SHEETS_PATH}/${id}`;

export interface Chip { key: string; name: string }
/** A column the player made: its chips, named once, then tapped per row. */
export interface OwnColumn { key: string; name: string; chips: Chip[]; /** A number a row (how many, what it cost), counted or typed, in place of chips. */ kind?: 'number' }
/** One entry, by its card, and which chips it has in each of the player's columns. */
export interface SheetRow { card: string; set: Record<string, string[]> }
export interface Sheet {
  title: string;
  rows: SheetRow[];
  own: OwnColumn[];
  /** The columns that show, in order: "own:a1", "field:Favorites", "stat:hp". Missing: the player's own, then the site's pick. */
  columns?: string[];
  group?: string;
  sort?: { by: string; down: boolean };
}

const words = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, max).trim() : '');
export const cleanTitle = (s: unknown) => words(s, TITLE_MAX);
export const cleanColumn = (s: unknown) => words(s, COLUMN_MAX);
export const cleanChip = (s: unknown) => words(s, CHIP_MAX);

/** A key for a new column or chip: never one already there, so a deleted one's ticks can't come back under a new name by chance. */
export function newKey(taken: { key: string }[], random = Math.random): string {
  for (;;) {
    const key = `k${random().toString(36).slice(2, 8)}`;
    if (key.length > 3 && !taken.some((t) => t.key === key)) return key;
  }
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** A sheet as it's kept in the account or on the device, read without trusting it. */
export function readSheet(title: unknown, v: unknown): Sheet {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const own = list(o.own).flatMap((c): OwnColumn[] => {
    const { key, name, chips, kind } = (c ?? {}) as Record<string, unknown>;
    if (typeof key !== 'string' || typeof name !== 'string') return [];
    return kind === 'number' ? [{ key, name, chips: [], kind }] : [{ key, name, chips: list(chips).filter((h): h is Chip => typeof (h as Chip)?.key === 'string' && typeof (h as Chip)?.name === 'string') }];
  });
  const rows = list(o.rows).flatMap((r): SheetRow[] => {
    const { card, set } = (r ?? {}) as Record<string, unknown>;
    if (typeof card !== 'string') return [];
    return [{ card, set: Object.fromEntries(Object.entries((set ?? {}) as Record<string, unknown>).map(([k, x]) => [k, list(x).filter((s): s is string => typeof s === 'string')])) }];
  });
  const sort = o.sort as Sheet['sort'] | undefined;
  return {
    title: typeof title === 'string' && title ? title : 'My sheet', rows, own,
    ...(Array.isArray(o.columns) ? { columns: o.columns.filter((c): c is string => typeof c === 'string') } : {}),
    ...(typeof o.group === 'string' ? { group: o.group } : {}),
    ...(typeof sort?.by === 'string' ? { sort: { by: sort.by, down: sort.down === true } } : {}),
  };
}
/** What save_sheet takes: only what's there. */
export const toSaved = (s: Sheet) => ({
  title: s.title, own: s.own, ...(s.columns ? { columns: s.columns } : {}), ...(s.group ? { group: s.group } : {}), ...(s.sort ? { sort: s.sort } : {}),
  rows: s.rows.map((r) => { const set = Object.entries(r.set).filter(([, v]) => v.length); return set.length ? { card: r.card, set: Object.fromEntries(set) } : { card: r.card }; }),
});

// ---------------------------------------------------------------- What a Block gives a sheet

/** `values`: words that rows can share. `number`: sorted as a number, never matched. `text`: a line to read. */
export interface SourceColumn { key: string; label: string; kind: 'values' | 'number' | 'text'; /** The builders' own order for the values. */ order?: string[]; spoiler?: true; /** Shown until the player picks their own. */ first?: true }
export type Value = string[] | string | null;
/** One entry: its card, its name in the address, its name, its picture and frame or its symbol, and a value per column. */
export interface SourceRow { c: string; s: string; n: string; i?: string; f?: EntryContent['iconFrame']; y?: string; x?: 1; v: Value[] }
export interface SheetSource { block: string; title: string; icon: string; type: Block['type']; page: string; tint: Tint; leads: Leads | null; columns: SourceColumn[]; rows: SourceRow[] }
/** A Block a sheet can be made from, for the picker. */
export interface SheetBlock { block: string; title: string; icon: string; type: Block['type']; tint: Tint; count: number; /** What its entries mostly are: figures to compare, or words rows can share. Null: neither, only reading. */ leads: Leads | null }
export type Leads = 'numbers' | 'values';

/** Where a game keeps its players' sheets: the Page and the Block, for a way in from anywhere else in the app. */
export interface SheetsHome { page: string; block: string }
export function sheetsHome(pages: Page[]): SheetsHome | null {
  for (const p of pages) { const b = p.blocks.find(isSheets); if (b) return { page: p.id, block: b.id }; }
  return null;
}
export const sheetHref = (game: string, home: SheetsHome, id: string) => `/g/${game}/${home.page}?sheet=${id}#${home.block}`;
/** They rank or plan what other Blocks hold: nothing of their own to make a sheet of. */
const holdsEntries = (b: Block) => b.type !== 'planner' && b.type !== 'tierlist';
const cardsIn = (b: Block) => b.entries.filter((e) => !e.header && e.ref?.card);
const VALUE_KINDS: FieldDef['kind'][] = ['tag', 'playable', 'place', 'list', 'links', 'yesno', 'when'];
/** A Block of figures (a tactics game's units, nine stats and a faction) opens on its figures; any other on what rows share. */
const leadsOf = (numbers: number, values: number): Leads | null => (numbers >= 3 && numbers > values ? 'numbers' : numbers + values > 0 ? 'values' : null);
/** By its fields alone, without reading an entry: for the list of what a sheet can be made of. */
function blockLeads(b: Block): Leads | null {
  let numbers = 0, values = 0;
  for (const f of shownFields(b)) {
    if (f.key.startsWith(FROM) || f.spoiler) continue;
    if (f.kind === 'chart') numbers += chartDefs(b, f).length;
    else if (f.kind === 'number') numbers++;
    else if (VALUE_KINDS.includes(f.kind)) values++;
  }
  return leadsOf(numbers, values);
}
/** Whether a Block has anything to line up in a sheet: for a way in from its own header or a party picked from it. */
export const compares = (b: Block) => holdsEntries(b) && blockLeads(b) !== null;
export const sheetBlocks = (pages: Page[]): SheetBlock[] => pages.flatMap((p) => p.blocks.filter(holdsEntries)
  .map((b) => ({ block: b.id, title: b.title, icon: b.icon, type: b.type, tint: p.tint, count: cardsIn(b).length, leads: blockLeads(b) })).filter((b) => b.count > 0));
/**
 * The ones worth a sheet (something to compare); all of them where none is. First, who's in the game (its units, its Pokémon): that's
 * what players line up and plan around, and what the Block's example is made of. Then the fullest.
 */
export function sheetStarts(blocks: SheetBlock[]): SheetBlock[] {
  const some = blocks.filter((b) => b.leads), who = (b: SheetBlock) => Number(b.type === 'characters');
  return (some.length ? some : blocks).slice().sort((a, b) => who(b) - who(a) || b.count - a.count);
}
/** What a new sheet of a Block is for, in the player's words: its button, and its name until they give it one. */
export const startWords = (b: Pick<SheetBlock, 'title' | 'leads'>) => (b.leads === 'numbers' ? `Compare ${b.title}` : b.leads === 'values' ? `${b.title} that go together` : `${b.title} sheet`);
const LINE = 120;
/** How many of the Block's columns show before the player picks. */
const FIRST = 4;
/** And of a Block of figures: its stats, all of them where there are this few. */
const FIGURES = 10;

/** A field's words that rows can share: a tag's values, or the names in a list ("Tall Grass: Common, at night" is Tall Grass). */
function valuesOf(e: EntryContent, f: FieldDef): string[] {
  if (isCategory(f)) return tagsOf(e, f.key);
  const { text, byRoute } = valueOf(e, f);
  const all = text ?? byRoute.map(([, t]) => t).join('\n');
  if (f.kind === 'links') return tagValues(linkItems(all).map((l) => l.name).join('\n'));
  if (f.kind === 'list') return tagValues(all.split('\n').map((l) => { const at = colonAt(l); return at > 0 ? l.slice(0, at) : l; }).join('\n'));
  return tagValues(all);
}

/** Everything a sheet of this Block needs: its columns, and what each entry has in them. */
export function sourceOf(page: Page, block: Block, symbol: (e: EntryContent) => string | undefined): SheetSource {
  const entries = cardsIn(block);
  const made: { col: SourceColumn; at: (e: EntryContent) => Value; rank: number }[] = [];
  for (const f of shownFields(block)) {
    if (f.key.startsWith(FROM)) continue;
    const base = { label: f.label, ...(f.spoiler ? { spoiler: true as const } : {}) };
    if (f.kind === 'chart') {
      for (const d of chartDefs(block, f)) made.push({ col: { ...base, key: `stat:${d.key}`, label: f.key === STATS ? d.label : `${d.label} (${f.label})`, kind: 'number' }, at: (e) => { const n = e.stats?.[d.key]; return n == null ? null : String(n); }, rank: 9 });
      continue;
    }
    const at = (e: EntryContent) => { const { text, byRoute } = valueOf(e, f); return (text ?? byRoute[0]?.[1])?.split('\n')[0].slice(0, LINE) ?? null; };
    if (f.kind === 'number') made.push({ col: { ...base, key: `field:${f.key}`, kind: 'number' }, at, rank: 9 });
    else if (f.kind === 'text' || f.kind === 'longtext') made.push({ col: { ...base, key: `field:${f.key}`, kind: 'text' }, at, rank: 9 });
    else if (VALUE_KINDS.includes(f.kind)) {
      const several = f.many || f.kind === 'links' || f.kind === 'list';
      made.push({
        col: { ...base, key: `field:${f.key}`, kind: 'values', ...(f.choices?.length ? { order: f.choices.map((c) => c.name) } : {}) },
        at: (e) => { const v = valuesOf(e, f).map((x) => x.slice(0, LINE)); return v.length ? v : null; }, rank: several ? 0 : f.kind === 'yesno' || f.kind === 'playable' ? 2 : 1,
      });
    }
  }
  const kept = made.map((m) => ({ ...m, values: entries.map(m.at) })).filter((m) => m.values.some((v) => v !== null));
  // Shown first: what rows can match on. A tag nearly everything shares (which Pokédex) says nothing about a pick of them.
  const useful = kept.filter((m) => m.col.kind === 'values' && !m.col.spoiler).map((m) => {
    const n = new Map<string, number>();
    for (const v of m.values) if (Array.isArray(v)) for (const x of v) n.set(x, (n.get(x) ?? 0) + 1);
    return { m, rank: Math.max(0, ...n.values()) > entries.length * 0.6 && entries.length > 4 ? 5 : m.rank };
  }).sort((a, b) => a.rank - b.rank).slice(0, FIRST);
  const open = kept.filter((m) => !m.col.spoiler);
  const figures = open.filter((m) => m.col.kind === 'number'), leads = leadsOf(figures.length, open.filter((m) => m.col.kind === 'values').length);
  // A Block of figures: the one thing its rows are grouped by, then the figures, which is what's compared.
  // (Its one-word tag, a faction or a kind, before a list of several: that's what such rows are told apart by.)
  const told = useful.find((u) => u.m.rank === 1) ?? useful[0];
  if (leads === 'numbers') for (const m of [...(told ? [told.m] : []), ...figures.slice(0, FIGURES)]) m.col.first = true;
  else for (const { m } of useful) m.col.first = true;
  if (leads !== 'numbers' && !useful.length) for (const m of kept.filter((x) => !x.col.spoiler && x.col.key !== `field:${DESCRIPTION}`).slice(0, FIRST)) m.col.first = true;
  return {
    block: block.id, title: block.title, icon: block.icon, type: block.type, page: page.id, tint: page.tint, leads, columns: kept.map((m) => m.col),
    rows: entries.map((e, i) => {
      const y = e.icon ? undefined : symbol(e);
      return { c: e.ref!.card, s: e.id, n: e.name, ...(e.icon ? { i: e.icon } : {}), ...(e.icon && e.iconFrame ? { f: e.iconFrame } : {}), ...(y ? { y } : {}), ...(e.spoiler ? { x: 1 as const } : {}), v: kept.map((m) => m.values[i]) };
    }),
  };
}
export function findSource(pages: Page[], id: string, symbol: (e: EntryContent, b: Block) => string | undefined): SheetSource | null {
  for (const p of pages) { const b = p.blocks.find((x) => x.id === id && holdsEntries(x)); if (b) return sourceOf(p, b, (e) => symbol(e, b)); }
  return null;
}
/**
 * A few of a Block's own entries that show what a sheet is for, for the Block's front door before the player has one: figures side by
 * side, or some that share something and one that doesn't. Never a spoiler, and only rows with something in the columns that show.
 */
export function exampleRows(src: SheetSource, n = 3): string[] {
  const first = src.columns.flatMap((c, at) => (c.first ? [{ c, at }] : []));
  const rows = src.rows.filter((r) => !r.x && first.some(({ at }) => r.v[at] != null));
  if (src.leads !== 'numbers') {
    let best: { has: SourceRow[]; rest: SourceRow[] } | null = null;
    for (const { c, at } of first) {
      if (c.kind !== 'values') continue;
      const by = new Map<string, SourceRow[]>();
      for (const r of rows) { const v = r.v[at]; if (Array.isArray(v)) for (const x of v) by.set(x, [...(by.get(x) ?? []), r]); }
      // Shared by a few, not by nearly all: that's a match worth seeing.
      for (const has of by.values()) if (has.length >= 2 && has.length <= Math.max(2, rows.length / 2) && (!best || has.length > best.has.length)) best = { has, rest: rows.filter((r) => !has.includes(r)) };
    }
    if (best) return [...best.has.slice(0, n - 1), ...best.rest.slice(0, 1)].map((r) => r.c);
  }
  const figures = first.filter(({ c }) => c.kind === 'number');
  const full = figures.length ? rows.filter((r) => figures.every(({ at }) => r.v[at] != null)) : rows;
  return (full.length >= 2 ? full : rows).slice(0, n).map((r) => r.c);
}
/** Only these entries of it: what a shared sheet sends. */
export const onlyRows = (src: SheetSource, cards: Set<string>): SheetSource => ({ ...src, rows: src.rows.filter((r) => cards.has(r.c)) });

/** Where an entry opens, or its place on its Page for a story row. */
export const entryHref = (game: string, src: Pick<SheetSource, 'page' | 'block' | 'type'>, slug: string) =>
  addressOf(game, { page: src.page, block: src.block, slug, type: src.type });

// ---------------------------------------------------------------- A sheet, laid out

/** A column as it shows: one of the Block's (`at`: its place in every row's values), or one of the player's. */
export interface Column { key: string; label: string; kind: SourceColumn['kind']; at: number; own?: OwnColumn; order?: string[]; spoiler?: boolean; first?: boolean; /** Its cells hold several (set by the table, for its width). */ many?: boolean }
export function allColumns(s: Pick<Sheet, 'own'>, src: Pick<SheetSource, 'columns'>): Column[] {
  return [...s.own.map((o): Column => ({ key: `own:${o.key}`, label: o.name, kind: o.kind === 'number' ? 'number' : 'values', at: -1, own: o })), ...src.columns.map((c, at): Column => ({ ...c, at }))];
}
/** The ones that show, in the player's order. One the Block no longer has isn't there. */
export function shownColumns(s: Sheet, src: Pick<SheetSource, 'columns'> & { rows?: SourceRow[] }): Column[] {
  const all = allColumns(s, src);
  if (s.columns) return s.columns.flatMap((k) => all.find((c) => c.key === k) ?? []);
  const first = all.filter((c) => c.own || c.first);
  // Until the player picks, a column none of their rows has anything in isn't shown: seven "–" say nothing.
  const lines = src.rows && s.rows.length ? linesOf(s, { rows: src.rows }).lines : [];
  if (!lines.length) return first;
  const filled = first.filter((c) => c.own || lines.some((l) => l.e.v[c.at] != null));
  return filled.some((c) => !c.own) ? filled : first;
}

/** A row with its entry. */
export interface Line { row: SheetRow; e: SourceRow }
/** The sheet's rows that are in the app, and how many aren't any more. */
export function linesOf(s: Pick<Sheet, 'rows'>, src: Pick<SheetSource, 'rows'>): { lines: Line[]; gone: number } {
  const by = new Map(src.rows.map((r) => [r.c, r]));
  const lines = s.rows.flatMap((row) => { const e = by.get(row.card); return e ? [{ row, e }] : []; });
  return { lines, gone: s.rows.length - lines.length };
}

/** What a row has in a column, as values (a chip's key, for the player's own). */
export function cellValues(l: Line, c: Column): string[] {
  if (c.own) { const has = l.row.set[c.own.key]; return !has?.length ? [] : c.own.kind === 'number' ? has.slice(0, 1) : c.own.chips.filter((h) => has.includes(h.key)).map((h) => h.key); }
  const v = l.e.v[c.at];
  return Array.isArray(v) ? v : v ? [v] : [];
}
export const valueName = (c: Column, v: string) => (c.own && c.own.kind !== 'number' ? c.own.chips.find((h) => h.key === v)?.name ?? '' : v);

/** The soft tints a shared value takes, the site's own, so every skin has them. */
export const MATCH_TINTS: Tint[] = ['sky', 'leaf', 'plum', 'sun', 'teal', 'berry', 'indigo', 'slate'];
export interface Match { n: number; tint: Tint }
/** A column's values that two or more rows share, the most shared first. The player's own chips keep one tint each, shared or not. */
export function matchesIn(lines: Line[], c: Column): Map<string, Match> {
  if (c.kind !== 'values') return new Map();
  const n = new Map<string, number>();
  for (const l of lines) for (const v of cellValues(l, c)) n.set(v, (n.get(v) ?? 0) + 1);
  if (c.own) return new Map(c.own.chips.map((h, i) => [h.key, { n: n.get(h.key) ?? 0, tint: MATCH_TINTS[i % MATCH_TINTS.length] }]));
  return new Map([...n].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v, k], i) => [v, { n: k, tint: MATCH_TINTS[i % MATCH_TINTS.length] }]));
}

export const numberIn = (v: string) => { const m = /-?\d[\d,]*(?:\.\d+)?/.exec(v); return m ? Number(m[0].replaceAll(',', '')) : null; };
/** Past this many values in the whole Block, "none of these has" is a wall of words, not something to spot. */
const MISSING_MAX = 24;
export interface Missing { column: Column; values: string[] }
/**
 * What none of the rows has, in each column that shows: the other side of a match (a team with no healer, a farm with nobody for the
 * beach). Only where the Block has a handful of values to have, and the rows have some of them but not all.
 */
export function missingIn(lines: Line[], columns: Column[], src: Pick<SheetSource, 'rows'>): Missing[] {
  if (lines.length < 2) return [];
  return columns.flatMap((c): Missing[] => {
    if (c.kind !== 'values' || c.own || c.spoiler) return [];
    const all = new Set<string>(), has = new Set<string>();
    for (const r of src.rows) { const v = r.v[c.at]; if (!r.x && Array.isArray(v)) for (const x of v) all.add(x); }
    if (all.size < 2 || all.size > MISSING_MAX) return [];
    for (const l of lines) for (const v of cellValues(l, c)) has.add(v);
    const values = [...all].filter((v) => !has.has(v)).sort(byOrder(c));
    return values.length && values.length < all.size ? [{ column: c, values }] : [];
  });
}
/** The highest figure in a stat's column, where the rows differ: what a compared sheet is read for. Only stats, where more is better;
 *  a price or a number in a list isn't. */
export function bestIn(lines: Line[], c: Column): number | null {
  if (c.kind !== 'number' || !c.key.startsWith('stat:')) return null;
  const all = lines.flatMap((l) => { const v = l.e.v[c.at]; const n = typeof v === 'string' ? numberIn(v) : null; return n === null ? [] : [n]; });
  if (all.length < 2) return null;
  const top = Math.max(...all);
  return top > Math.min(...all) ? top : null;
}
/** Values in the builders' (or the player's) own order, the rest by name. */
function byOrder(c: Column) {
  const order = new Map((c.own ? c.own.chips.map((h) => h.key) : c.order ?? []).map((v, i) => [v, i]));
  return (a: string, b: string) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6) || a.localeCompare(b, undefined, { numeric: true });
}
/** Sorted by a column, a row with nothing there always last, whichever way. */
export function sortLines(lines: Line[], sort: Sheet['sort'], columns: Column[]): Line[] {
  const byName = (a: Line, b: Line) => a.e.n.localeCompare(b.e.n);
  if (!sort) return lines;
  const way = sort.down ? -1 : 1;
  const c = columns.find((x) => x.key === sort.by);
  if (!c) return sort.by === 'name' ? [...lines].sort((a, b) => way * byName(a, b)) : lines;
  const order = byOrder(c);
  const keyed = lines.map((l) => { const v = cellValues(l, c)[0]; return { l, v, n: c.kind === 'number' && v !== undefined ? numberIn(v) : null }; });
  return keyed.sort((a, b) => {
    const none = Number(a.v === undefined) - Number(b.v === undefined);
    if (none || a.v === undefined || b.v === undefined) return none || byName(a.l, b.l);
    return way * (a.n !== null && b.n !== null ? a.n - b.n : order(a.v, b.v)) || byName(a.l, b.l);
  }).map((k) => k.l);
}

export interface Group { /** Null: nothing in that column. */ value: string | null; name: string; tint?: Tint; lines: Line[] }
/**
 * The rows under each value of a column; one with two values is under both. Rows the player hasn't sorted yet come first in a column
 * of their own (tap a chip and the next moves up), and last in the Block's. Groups go in the column's own order where it has one,
 * else the biggest first: that's where the matches are.
 */
export function groupLines(lines: Line[], c: Column | undefined, matches?: Map<string, Match>): Group[] | null {
  if (!c) return null;
  const by = new Map<string, Line[]>(), none: Line[] = [];
  for (const l of lines) {
    const values = cellValues(l, c);
    if (!values.length) none.push(l);
    for (const v of values) { const at = by.get(v); if (at) at.push(l); else by.set(v, [l]); }
  }
  const order = byOrder(c), ordered = Boolean(c.own || c.order?.length || c.kind === 'number');
  const groups = [...by].sort((a, b) => (ordered ? 0 : b[1].length - a[1].length) || order(a[0], b[0])).map(([v, ls]): Group => ({ value: v, name: valueName(c, v), tint: matches?.get(v)?.tint, lines: ls }));
  if (!none.length) return groups;
  const rest: Group = { value: null, name: `${c.label}: ${c.own ? 'not set' : 'none'}`, lines: none };
  return c.own ? [rest, ...groups] : [...groups, rest];
}

// ---------------------------------------------------------------- Changing one

export const hasRow = (s: Sheet, card: string) => s.rows.some((r) => r.card === card);
export const toggleRow = (s: Sheet, card: string): Sheet => (hasRow(s, card) ? { ...s, rows: s.rows.filter((r) => r.card !== card) }
  : s.rows.length >= MAX_ROWS ? s : { ...s, rows: [...s.rows, { card, set: {} }] });
export const addRows = (s: Sheet, cards: string[]): Sheet => ({ ...s, rows: [...s.rows, ...cards.filter((c) => !hasRow(s, c)).map((card) => ({ card, set: {} }))].slice(0, MAX_ROWS) });
/** Only the row it's about is a new object, so only that row is drawn again. */
export const toggleChip = (s: Sheet, card: string, col: string, chip: string): Sheet => ({ ...s, rows: s.rows.map((r) => {
  if (r.card !== card) return r;
  const has = r.set[col] ?? [];
  return { ...r, set: { ...r.set, [col]: has.includes(chip) ? has.filter((x) => x !== chip) : [...has, chip] } };
}) });
/** A number as it's kept: up to nine digits and three after the point, the database's own rule (20270116000000_sheet_numbers.sql). */
export function cleanNumber(v: string): string | null {
  const t = v.trim().replace(',', '.');
  return /^-?\d{1,9}(\.\d{1,3})?$/.test(t) ? String(Number(t)) : null;
}
/** A row's number in one of the player's number columns, or none. */
export const setNumber = (s: Sheet, card: string, col: string, value: string | null): Sheet => ({ ...s, rows: s.rows.map((r) => {
  if (r.card !== card) return r;
  const set = Object.fromEntries(Object.entries(r.set).filter(([k]) => k !== col));
  return { ...r, set: value === null ? set : { ...set, [col]: [value] } };
}) });
export interface Total { key: string; label: string; sum: number }
/** What adds up: the player's own numbers, and a Block's number fields (a price, an amount). Never a stat: nobody wants nine units' Speed
 *  added together. Only where two or more rows have a number. */
export function totalsOf(lines: Line[], columns: Column[]): Total[] {
  return columns.flatMap((c): Total[] => {
    if (c.kind !== 'number' || c.key.startsWith('stat:')) return [];
    const all = lines.flatMap((l) => { const v = cellValues(l, c)[0]; const n = v === undefined ? null : numberIn(v); return n === null ? [] : [n]; });
    return all.length < 2 ? [] : [{ key: c.key, label: c.label, sum: Math.round(all.reduce((a, b) => a + b, 0) * 1000) / 1000 }];
  });
}
/** Adds one of the player's columns, or changes it. A new one shows after their others, before the Block's. */
export function putOwn(s: Sheet, col: OwnColumn): Sheet {
  if (s.own.some((o) => o.key === col.key)) return { ...s, own: s.own.map((o) => (o.key === col.key ? col : o)) };
  const shown = s.columns && (() => { const last = s.columns.findLastIndex((k) => k.startsWith('own:')); return [...s.columns.slice(0, last + 1), `own:${col.key}`, ...s.columns.slice(last + 1)]; })();
  return { ...s, own: [...s.own, col], ...(shown ? { columns: shown } : {}) };
}
/** Takes one away, with every chip tapped in it. */
export function dropOwn(s: Sheet, key: string): Sheet {
  const id = `own:${key}`;
  return { ...s, own: s.own.filter((o) => o.key !== key), columns: s.columns?.filter((k) => k !== id), group: s.group === id ? undefined : s.group, sort: s.sort?.by === id ? undefined : s.sort,
    rows: s.rows.map((r) => (r.set[key] ? { ...r, set: Object.fromEntries(Object.entries(r.set).filter(([k]) => k !== key)) } : r)) };
}
/** A column's header: this column up, then down, then as they were added. */
export const nextSort = (sort: Sheet['sort'], by: string): Sheet['sort'] => (sort?.by !== by ? { by, down: false } : sort.down ? undefined : { by, down: true });

/** Someone's shared sheet as the start of one's own: its rows, columns and chips, and nothing of who made it. */
export const copyOf = (s: Sheet): Sheet => ({ ...s, title: cleanTitle(`${s.title} (copy)`) || 'My sheet', rows: s.rows.slice(0, MAX_ROWS).map((r) => ({ card: r.card, set: { ...r.set } })), own: s.own.map((o) => ({ ...o, chips: [...o.chips] })) });

// ---------------------------------------------------------------- Sharing

/** What public.shared_sheet answers. */
/** One of public.shared_sheets' answers: a sheet a player shared in this game, for the Block's "Shared by players". */
export interface SharedHead { id: string; block: string; title: string; rows: number; maker: string }
export interface SharedAnswer { id: string; game: string; block: string; title: string; sheet: unknown; updated_at: string; maker: string }
export const rowCount = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`;
export function sheetError(message: string): string {
  if (/fetch|network|load failed/i.test(message)) return "Couldn't reach the village. It's kept on this device and saves when you're back.";
  if (/permission denied|jwt|not authenticated/i.test(message)) return 'Sign in again to save your sheet.';
  return /[.!]$/.test(message.trim()) && message.length < 160 ? message : "Couldn't save your sheet. Try again.";
}
