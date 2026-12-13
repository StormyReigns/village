// Entry stats (a weapon's Might, Hit...) compared across a Block: how good each number is,
// its place in the Block, and the heatmap color for it. Used by the "table" look, the
// entry panel and share pictures, so they all agree.

import type { Entry, StatDef } from '@/data/pages/types';

export interface Range { min: number; max: number }

// A stat's values among a list of entries, sorted low to high, worked out once per list and stat.
// A Block draws one small heat-colored number per entry per stat, each asking for its range and
// place among all the others: without this, a few hundred items meant a few hundred full passes
// over the list per stat on every draw (the Items page froze for half a second on a phone).
const sortedCache = new WeakMap<Entry[], Map<string, number[]>>();
function sortedValues(entries: Entry[], key: string): number[] {
  let byKey = sortedCache.get(entries);
  if (!byKey) { byKey = new Map(); sortedCache.set(entries, byKey); }
  let n = byKey.get(key);
  if (!n) {
    n = entries.map((e) => e.stats?.[key]).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    byKey.set(key, n);
  }
  return n;
}
/** How many sorted values are below v (lower) or at most v (upper). */
function bound(n: number[], v: number, upper: boolean) {
  let lo = 0, hi = n.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (upper ? n[m] <= v : n[m] < v) lo = m + 1; else hi = m; }
  return lo;
}

/** The lowest and highest value of a stat among these entries, or null if none have it. */
export function rangeOf(entries: Entry[], key: string): Range | null {
  const n = sortedValues(entries, key);
  return n.length ? { min: n[0], max: n[n.length - 1] } : null;
}

/** How good a value is next to the others: 0 the worst, 1 the best, 0.5 when they're all the same. */
export function goodness(def: StatDef, v: number, r: Range): number {
  if (r.max === r.min) return 0.5;
  const t = (v - r.min) / (r.max - r.min);
  return def.better === 'high' ? t : 1 - t;
}

/** Its place among the entries that have the stat: 1 is the best. Ties share a place. */
export function placeOf(def: StatDef, v: number, entries: Entry[]): { place: number; of: number; tied: boolean } {
  const n = sortedValues(entries, def.key);
  const below = bound(n, v, false), atMost = bound(n, v, true);
  const better = def.better === 'high' ? n.length - atMost : below;
  return { place: better + 1, of: n.length, tied: atMost - below > 1 };
}

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

/** "Best of 30", "3rd of 30", "Tied 12th of 30", "Worst of 30". 1st is always the best, even for Weight. */
export function placeText(p: { place: number; of: number; tied: boolean }) {
  if (p.of < 2) return '';
  if (p.place === 1) return p.tied ? `Tied best of ${p.of}` : `Best of ${p.of}`;
  if (p.place === p.of && !p.tied) return `Worst of ${p.of}`;
  return `${p.tied ? 'Tied ' : ''}${ordinal(p.place)} of ${p.of}`;
}

// Heatmap colors: one hue, gray for worse up to the Page's own color for better, so the
// table belongs to its Page. One hue reads by lightness alone, which works for colorblind
// players too, and every cell also shows its number. Ink text stays readable at the top end.

/** How much of the Page color the best cell gets, in percent. */
export const HEAT_MAX = 55;

/** The cell color for a goodness from 0 to 1, as CSS: gray mixed with the Page color. */
export function heatFill(g: number, color: string): string {
  return `color-mix(in srgb, ${color} ${Math.round(Math.max(0, Math.min(1, g)) * HEAT_MAX)}%, var(--card-2))`;
}

/** A stat's value, goodness and place within the given entries, or null if the entry lacks it. */
export function statFacts(def: StatDef, entry: Entry, among: Entry[]) {
  const v = entry.stats?.[def.key];
  const r = rangeOf(among, def.key);
  if (typeof v !== 'number' || !r) return null;
  const g = goodness(def, v, r);
  return { value: v, goodness: g, ...placeOf(def, v, among) };
}

/** Orders entries by a stat, best first (or worst first). Entries without it go last. */
export function byStat(def: StatDef, worst = false) {
  return (a: Entry, b: Entry) => {
    const x = a.stats?.[def.key], y = b.stats?.[def.key];
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    const d = def.better === 'high' ? y - x : x - y;
    return worst ? -d : d;
  };
}

/** Short forms for stat names where space is tight, the ones players know from the games:
 *  MT, HIT, WT and CRT for weapons (Matt, 2026-11-16), STR, DEF, SPD... for characters. */
const ABBREVIATIONS: [RegExp, string][] = [
  [/^might$/i, 'MT'], [/^hit$/i, 'HIT'], [/^weight$/i, 'WT'], [/^crit(ical)?$/i, 'CRT'],
  [/^avoid$/i, 'AVO'], [/^range$/i, 'RNG'], [/^uses$/i, 'USE'], [/^hp$/i, 'HP'],
  [/^str(ength)?$/i, 'STR'], [/^mag(ic)?$/i, 'MAG'], [/^def(en[cs]e)?$/i, 'DEF'], [/^res(istance)?$/i, 'RES'],
  [/^(spd|speed)$/i, 'SPD'], [/^(lck|luck)$/i, 'LCK'], [/^(skl|skill)$/i, 'SKL'], [/^dex(terity)?$/i, 'DEX'],
  [/^cha(rm|risma)?$/i, 'CHA'], [/^(mov|move|movement)$/i, 'MOV'],
];

/** A stat's short form: a known one, else the name itself up to four letters, else the
 *  first letters of its words ("Magic defense": MD), else its first three letters. */
export function statAbbr(label: string) {
  const t = label.trim();
  const known = ABBREVIATIONS.find(([re]) => re.test(t));
  if (known) return known[1];
  if (t.length <= 4) return t.toUpperCase();
  const words = t.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join('') : t.slice(0, 3)).toUpperCase();
}
