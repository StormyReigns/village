// The Checklist's board, for long collections (docs/blocks/checklist.md, "The board"): when a list shows as
// tiles, what each tile holds, the meters at the top (one per choice of the counted tag, with rewards along
// the way and sets), which area is closest to finished, and what a tick just did. Pure, so it's tested.

import type { Block, Choice, EntryContent, FieldDef } from '@/data/pages/types';
import { choicesOf, extraFields, groupField } from './fields.ts';

/** A grouped list longer than this shows as a board, unless Set up says always or never. */
export const BOARD_AT = 40;

/** The tag counted at the top of the board: one meter per choice. One field at most. */
export const countField = (block: Pick<Block, 'fields' | 'type'>) => extraFields(block).find((f) => f.count && f.kind === 'tag');

/** Whether a Checklist shows as a board: it's grouped, nothing has a deadline, and it's long (or Set up says so). */
export function showsBoard(block: Pick<Block, 'fields' | 'type'>, count: number, deadlines: boolean) {
  const by = groupField(block);
  if (!by || deadlines || by.board === 'never') return false;
  return by.board === 'always' || count > BOARD_AT;
}

/** An entry's value in a tag or place field, as one line (a place's first line). */
export function valueIn(e: EntryContent, f: Pick<FieldDef, 'key' | 'kind'>) {
  const raw = f.kind === 'tag' || f.kind === 'playable' ? e.categories[f.key] : e.sections.find((s) => s.label === f.key)?.text;
  return (raw ?? '').split('\n')[0].trim();
}

/** Values in the order of the field's list, then any others A to Z, then entries with none. */
function ordered(values: string[], f: Pick<FieldDef, 'choices'>) {
  const order = choicesOf(f).map((c) => c.name.toLowerCase());
  const rank = (v: string) => { const i = order.indexOf(v.toLowerCase()); return i >= 0 ? i : v ? order.length : Infinity; };
  return [...new Set(values)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true }));
}

export interface Area<E extends EntryContent> { name: string; items: E[]; left: E[]; got: number; done: boolean }

/** The tiles: one per value of the group field, in its list's order. Entries with no value go last, as "Somewhere else". */
export function areasOf<E extends EntryContent>(entries: E[], by: FieldDef, isDone: (e: E) => boolean): Area<E>[] {
  const byName = new Map<string, E[]>();
  for (const e of entries) {
    const v = valueIn(e, by);
    byName.set(v, [...(byName.get(v) ?? []), e]);
  }
  return ordered([...byName.keys()], by).map((v) => {
    const items = byName.get(v)!;
    const left = items.filter((e) => !isDone(e));
    return { name: v || 'Somewhere else', items, left, got: items.length - left.length, done: left.length === 0 };
  });
}

/** Next up: of the areas started but not finished, the one with the fewest left (the earliest on a tie). Before
 *  anything is started, the first area in the list's order, which is usually where the game starts. */
export function closestArea<E extends EntryContent>(areas: Area<E>[]) {
  let best: Area<E> | undefined;
  for (const a of areas) if (a.left.length && a.got > 0 && (!best || a.left.length < best.left.length)) best = a;
  return best ?? areas.find((a) => a.left.length);
}

export interface Meter {
  name: string; got: number; total: number; done: boolean;
  /** Rewards along the way, each with where its notch sits (0 to 1) and whether it's reached. */
  rewards: { at: number; what: string; reached: boolean; place: number }[];
  /** The next reward not reached yet, and how many more it takes. */
  next?: { at: number; what: string; more: number };
  /** Sets: how many whole ones, and how far into the next. */
  set?: { every: number; makes: string; whole: number; part: number };
}

/** One meter per value of the counted tag, in its list's order. */
export function metersOf<E extends EntryContent>(entries: E[], f: FieldDef, isDone: (e: E) => boolean): Meter[] {
  const choices = choicesOf(f);
  const byName = new Map<string, E[]>();
  for (const e of entries) {
    const v = valueIn(e, f);
    if (v) byName.set(v, [...(byName.get(v) ?? []), e]);
  }
  return ordered([...byName.keys()], f).map((name) => {
    const items = byName.get(name)!;
    const got = items.filter(isDone).length;
    const c = choices.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return meter(name, got, items.length, c);
  });
}

export function meter(name: string, got: number, total: number, c?: Choice): Meter {
  const rewards = [...(c?.rewards ?? [])].filter((r) => r.at > 0 && r.what?.trim()).sort((a, b) => a.at - b.at)
    .map((r) => ({ at: r.at, what: r.what.trim(), reached: got >= r.at, place: Math.min(1, r.at / Math.max(total, 1)) }));
  const up = rewards.find((r) => !r.reached);
  const every = c?.every && c.every > 1 ? Math.floor(c.every) : 0;
  return {
    name, got, total, done: total > 0 && got >= total, rewards,
    next: up ? { at: up.at, what: up.what, more: up.at - got } : undefined,
    set: every && c?.makes?.trim() ? { every, makes: c.makes.trim(), whole: Math.floor(got / every), part: got % every } : undefined,
  };
}

/** The line under a meter, and in the bar after a tick: the next reward first, else the next set, else what's left. */
export function meterLine(m: Meter): string {
  if (m.done) return `All ${m.total} found.`;
  if (m.next) return `${m.next.more} more and you get ${withArticle(m.next.what)}.`;
  if (m.set) return m.set.part === 0 && m.got > 0 ? `A whole new ${m.set.makes}!` : `${m.set.every - m.set.part} more for the next ${m.set.makes}.`;
  return `${m.total - m.got} left to find.`;
}

/** "a Piece of Heart", but "20 Bombchus" and "the Master Sword" as written. */
function withArticle(what: string) {
  if (/^(a|an|the|\d|[0-9,]+)\b/i.test(what) || /^\d/.test(what)) return what;
  return (/^[aeiou]/i.test(what) ? 'an ' : 'a ') + what;
}

// ------------------------------------------------------------------ Show what I can get (slice 2)

/** The tags players can filter the board by. */
export const filterFields = (block: Pick<Block, 'fields' | 'type'>) => extraFields(block).filter((f) => f.filter && f.kind === 'tag');

/** A filter's chips: the choices that count as nothing else ("Child", "Adult"; not "Either age"). */
export const chipsOf = (f: Pick<FieldDef, 'choices'>) => choicesOf(f).filter((c) => !c.also?.length).map((c) => c.name);

/** Whether an entry shows with this chip picked: it has no value, the picked one, or one that counts as it. */
export function passes(e: EntryContent, f: FieldDef, pick: string) {
  const v = valueIn(e, f);
  if (!v || v.toLowerCase() === pick.toLowerCase()) return true;
  const c = choicesOf(f).find((x) => x.name.toLowerCase() === v.toLowerCase());
  return Boolean(c?.also?.some((a) => a.toLowerCase() === pick.toLowerCase()));
}

/** A list or links field's names: the part before a colon on each line ("Hookshot", "Bug: any"). */
export const namesIn = (text: string) => text.split('\n').map((l) => l.split(':')[0].trim()).filter(Boolean);

/** The field whose names point at an Items Block (Set up's "Names point at"), for "With what I have". */
export const needField = (block: Pick<Block, 'fields' | 'type'>, isItems: (blockId: string) => boolean) =>
  extraFields(block).find((f) => f.kind === 'links' && !!f.to && isItems(f.to));

/** What an entry needs that the player hasn't marked Got it: names matched to the items they mean.
 *  Names that aren't items (a Cucco) don't count against it. */
export function missing<R extends { name: string; id?: string }>(e: EntryContent, f: FieldDef, rows: R[], have: (r: R) => boolean): R[] {
  const text = e.sections.find((s) => s.label === f.key)?.text ?? '';
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r]));
  return namesIn(text).map((n) => byName.get(n.toLowerCase())).filter((r): r is R => !!r && !have(r));
}
