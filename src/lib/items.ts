// Small helpers for the Items Block (src/components/app/Items.tsx; docs/blocks/items.md, the 2026-12-13 redesign).

interface Stat { key: string; label: string; better: 'high' | 'low'; headline?: boolean }
interface Numbered { stats?: Record<string, number> }

/**
 * The number columns on a section's rows (Matt, 2026-12-13: "worried about how the block will work on new game
 * apps"): every stat the section's items have, in Set up order, so a new game needs no setup and a type without
 * crit shows no Crit. `room` says where each fits: 0 on every screen (four on a phone), 1 from a tablet up (six),
 * 2 on a computer. Starred stats come first in line for the room; with nothing starred it's Set up order.
 */
export function rowColumns<D extends Stat>(defs: D[], items: Numbered[]): { def: D; room: 0 | 1 | 2 }[] {
  const have = defs.filter((d) => items.some((e) => typeof e.stats?.[d.key] === 'number'));
  const order = [...have.filter((d) => d.headline), ...have.filter((d) => !d.headline)];
  return have.map((def) => { const i = order.indexOf(def); return { def, room: i < 4 ? 0 : i < 6 ? 1 : 2 }; });
}

/** How a category shows: as a builder pinned it, else detailed when any of its items has a number, else simple. */
export function categoryView(items: Numbered[], defs: Stat[], pinned?: 'simple' | 'detailed'): 'simple' | 'detailed' {
  if (pinned) return pinned;
  return items.some((e) => defs.some((d) => typeof e.stats?.[d.key] === 'number')) ? 'detailed' : 'simple';
}

/** A simple section's grid gets A to Z letters from this many items. (Search and filter are on every section since
 *  Matt's 2026-12-13 review; this was once the line for those too.) */
export const LETTERS_FROM = 20;

/** The best value of a stat among a few items, or undefined when there's no clear best (all tied, or fewer than two). */
export function bestValue(values: (number | undefined)[], better: 'high' | 'low'): number | undefined {
  const xs = values.filter((v): v is number => typeof v === 'number');
  if (xs.length < 2) return undefined;
  const best = better === 'high' ? Math.max(...xs) : Math.min(...xs);
  return xs.every((x) => x === best) ? undefined : best;
}

/** The letter a name files under in an A to Z list: its first letter, or "#" for anything else. */
export const azLetter = (name: string) => { const c = name.trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };


/** Letter ranks as games use them, best first: S, then A down to F. A range ("B–A") sits
 *  with its best letter, after the plain rank. */
const LETTERS = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E', 'F'];
const letterOf = (v: string) => /^(S{1,3}|[A-F])(?:\s*[–-]\s*(S{1,3}|[A-F]))?\+?$/.exec(v.trim());
const bestLetter = (v: string) => {
  const m = letterOf(v);
  if (!m) return -1;
  return Math.min(...[m[1], m[2]].filter(Boolean).map((l) => LETTERS.indexOf(l)));
};

/**
 * The order a tag's groups show in: letter ranks best first (S, A, B... with "No rank" and
 * the like after them) when most values are letters; otherwise as they first appear, which
 * is the builders' order.
 */
export function groupOrder(values: string[]): string[] {
  const letters = values.filter((v) => letterOf(v));
  if (letters.length < Math.max(2, values.length / 2)) return values;
  const at = (v: string) => (letterOf(v) ? bestLetter(v) : LETTERS.length);
  // Within a letter, the plain rank first ("A" before "B–A").
  return [...values].sort((a, b) => at(a) - at(b) || Number(a.length > 1) - Number(b.length > 1) || values.indexOf(a) - values.indexOf(b));
}

/** Sections with fewer items than this fold into one "Other" section (Matt, 2026-11-16), unless a builder listed them. */
export const SMALL_SECTION = 5;

/**
 * Folds the small sections (and any untagged "Other") into one "Other" at the end, keeping
 * their order inside it and naming the types it holds. Left alone when only one section is
 * small (an "Other" of one type would just rename it) or when every section is small.
 * `listed`: the choices a builder made for the tag. Those were picked on purpose, so they keep
 * their sections however small (Matt, 2026-12-27).
 */
export function foldSmall<T>(groups: { name: string; items: T[] }[], listed: string[] = [], min = SMALL_SECTION, other = 'Other'): { name: string; items: T[]; holds?: string[] }[] {
  const small = groups.filter((g) => (g.items.length < min && !listed.includes(g.name)) || g.name === other);
  const big = groups.filter((g) => !small.includes(g));
  if (small.length < 2 || !big.length) return groups;
  return [...big, { name: other, items: small.flatMap((g) => g.items), holds: small.map((g) => g.name).filter((n) => n !== other) }];
}

/** A reach or span as a short text field holds it ("1", "1–2", "3-10"), as its low and high ends; null otherwise. */
export function parseSpan(text: string | undefined): [number, number] | null {
  const m = /^\s*(\d+)\s*(?:[–-]\s*(\d+))?\s*$/.exec(text ?? '');
  if (!m) return null;
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

/** Whether a short text field reads as a measure (every item's value a number or a span, like Range): Compare puts it
 *  with the numbers, under Stats, rather than with the words. */
export const isMeasure = (values: (string | undefined)[]) => values.some((v) => v) && values.every((v) => !v || parseSpan(v));

/** How good each value is among a few (0 worst to 1 best), for the heat in Compare; null when they're all the same,
 *  or for an item without one. */
export function heatAmong(values: (number | undefined)[], better: 'high' | 'low'): (number | null)[] {
  const xs = values.filter((v): v is number => typeof v === 'number');
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return values.map((v) => (typeof v !== 'number' || hi === lo ? null : better === 'high' ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)));
}

/** Compare's "Differences only": a row stays unless every item has the same value (empty counts as a value). */
export const differs = (values: (string | number | undefined)[]) => new Set(values.map((v) => (v === undefined || v === '' ? '' : String(v).trim()))).size > 1;

const sentences = (line: string) => line.trim().split(/(?<=[.!?])\s+/).filter(Boolean);

/**
 * What every item in a section says it does ("Breaks rocks faster" on every steak), sentence by sentence, in the first
 * one's order: said once over the rows, not on each. None when even one item doesn't say it, or there's only one item.
 */
export function saidByAll(lines: (string | undefined)[]): string[] {
  if (lines.length < 2 || lines.some((l) => !l?.trim())) return [];
  const [first, ...rest] = lines.map((l) => sentences(l!));
  return first.filter((x) => rest.every((r) => r.includes(x)));
}

/** What's left of an item's line: its own words. */
export const ownWords = (line: string | undefined, shared: string[]) => sentences(line ?? '').filter((x) => !shared.includes(x)).join(' ');
