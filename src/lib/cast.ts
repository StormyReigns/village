import type { Block, Entry, FieldDef } from '@/data/pages';
import { shownFields, valueOf } from './fields.ts';

// How a Characters Block opens and what it can be narrowed by (docs/blocks/characters.md).

/** More characters than this open as a List: a strip of pieces is slow to find someone in. */
export const PROFILES_MAX = 12;
export const opensAsList = (block: Pick<Block, 'entries'>) => block.entries.filter((e) => !e.header).length > PROFILES_MAX;

/** More entries than this open as a wall of pictures with letters down its side (Build 72): a list this long is only flicked past. The
 *  one number to change. */
export const GRID_PAST = 60;
/** Counted as a player first sees the Block, its spoilers hidden (like the numbers on the Pages), so it never changes as they're shown. */
export const isLong = (block: Pick<Block, 'entries'>) => block.entries.filter((e) => !e.header && !e.spoiler).length > GRID_PAST;

/** "Child and adult" is both a Child and an Adult. */
const partsOf = (text: string | undefined) => (text ?? '').split(/\s*[,;/&]\s*|\s+(?:and|or)\s+/i).map((p) => p.trim()).filter(Boolean);
const key = (p: string) => p.toLowerCase();

/** A short text players can narrow the cast by, and its values ("Met as": Child, Adult). */
export interface EitherFilter { field: FieldDef; values: string[] }

/**
 * The short text field whose values are a few words that also come together ("Child", "Adult", "Child and adult"). A tag
 * holds one value, so filtering a tag by Child would leave out everyone who's both. Found from the entries, so a Builder
 * has nothing to set up; an age in years or a voice actor has too many values to count.
 */
export function eitherFilter(block: Pick<Block, 'fields' | 'type'>, entries: Entry[]): EitherFilter | null {
  for (const field of shownFields(block)) {
    if (field.kind !== 'text' || field.spoiler) continue;
    const all = entries.map((e) => partsOf(valueOf(e, field).text)).filter((p) => p.length);
    const both = all.find((p) => p.length > 1);
    // Most of the cast has one, and at least one is both.
    if (!both || all.length < entries.length * 0.8) continue;
    const counts = new Map<string, { label: string; n: number }>();
    for (const p of [both, ...all]) for (const v of p) counts.set(key(v), { label: counts.get(key(v))?.label ?? v[0].toUpperCase() + v.slice(1), n: (counts.get(key(v))?.n ?? 0) + 1 });
    const values = [...counts.values()];
    if (values.length < 2 || values.length > 4 || values.some((v) => v.n < 3 || /\d/.test(v.label))) continue;
    return { field, values: values.map((v) => v.label) };
  }
  return null;
}

/** Whether an entry has this value, on its own or with another. */
export const isEither = (e: Entry, f: EitherFilter, value: string) => partsOf(valueOf(e, f.field).text).some((p) => key(p) === key(value));
