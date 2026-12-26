// Tags that hold several values, and filters that combine (docs/blocks/characters.md, "Tags that hold several").
//
// A tag's value is kept on an entry as it always was, one string per tag in `categories`. A tag a builder marks
// "Can have more than one" (`many` on its field) keeps one value per line, as a list does, so nothing in the
// database changes and a tag with one value reads the same either way. Read a tag through tagValues (each value)
// or tagText (all of them as words), never by comparing the string.

import type { Choice, EntryContent } from '@/data/pages/types';

type Tagged = Pick<EntryContent, 'categories'>;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A tag's values, in order, without blanks or repeats. */
export function tagValues(raw?: string | null): string[] {
  const out: string[] = [];
  for (const line of (raw ?? '').split('\n')) {
    const v = line.trim();
    if (v && !out.some((x) => same(x, v))) out.push(v);
  }
  return out;
}
/** The values as they're kept: one per line. */
export const joinTags = (values: string[]) => tagValues(values.join('\n')).join('\n');
/** The values as words: "Burn, Fly". */
export const tagText = (raw?: string | null) => tagValues(raw).join(', ');
/** An entry's values for a tag. */
export const tagsOf = (e: Tagged, key: string) => tagValues(e.categories[key]);
export const hasTag = (e: Tagged, key: string, value: string) => tagsOf(e, key).includes(value);

/** Turns one value on or off in a tag's kept string. */
export function toggleTag(raw: string, value: string): string {
  const now = tagValues(raw);
  return joinTags(now.some((v) => same(v, value)) ? now.filter((v) => !same(v, value)) : [...now, value]);
}

/** Every value of a tag among these entries, with how many have it, in the order they come. */
export function tagCounts(entries: Tagged[], key: string): [string, number][] {
  const counts = new Map<string, number>();
  for (const e of entries) for (const v of tagsOf(e, key)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts];
}

/**
 * A pasted cell for a tag that holds several: one per line, or on one line with commas or semicolons between. A
 * value that's on the tag's list takes the list's spelling, and one with a comma of its own stays whole.
 */
export function readTags(cell: string, choices: Choice[] = []): string {
  const listed = (v: string) => choices.find((c) => same(c.name, v.trim()))?.name;
  const parts = /[\r\n]/.test(cell) || listed(cell) ? cell.split(/\r\n?|\n/) : cell.split(/[,;]/);
  return joinTags(parts.map((v) => listed(v) ?? v));
}

// ---------------------------------------------------------------------------- filters that combine

/** One picked value of one tag. */
export interface Picked { key: string; value: string }

/** An entry shows when it has every picked value. */
export const passesPicks = (e: Tagged, picks: Picked[]) => picks.every((p) => hasTag(e, p.key, p.value));

/** Tapping a chip: off if it was on. On, it joins the other picks; a tag with one value per entry swaps its pick,
 *  since nothing could have both. */
export function togglePick(picks: Picked[], p: Picked, many: boolean): Picked[] {
  const is = (x: Picked) => x.key === p.key && x.value === p.value;
  if (picks.some(is)) return picks.filter((x) => !is(x));
  return [...(many ? picks : picks.filter((x) => x.key !== p.key)), p];
}

/** Whether any entry holds more than one value of a tag. */
export const holdsSeveral = (entries: Tagged[], key: string) => entries.some((e) => tagsOf(e, key).length > 1);

/**
 * A tag's chips given everything picked: each value with how many entries tapping it would leave, so no chip leads
 * to an empty list. Values already picked always stay, so they can be turned off. `all` is the count with none of
 * this tag's values picked.
 */
export function pickCounts(entries: Tagged[], key: string, picks: Picked[], many: boolean): { all: number; values: [string, number][] } {
  const others = entries.filter((e) => passesPicks(e, picks.filter((p) => p.key !== key)));
  const left = new Map(tagCounts(many ? others.filter((e) => passesPicks(e, picks)) : others, key));
  const mine = new Set(picks.filter((p) => p.key === key).map((p) => p.value));
  const values = tagCounts(entries, key).map(([v]) => [v, left.get(v) ?? 0] as [string, number]).filter(([v, n]) => n > 0 || mine.has(v));
  return { all: others.length, values };
}
