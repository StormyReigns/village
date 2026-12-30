import type { Route } from '@/data/content/types';

// Filters that narrow what a player sees (CLAUDE.md, "Remembered filters"): the route they picked, a Checklist's
// "Who and when" and "With what I have". While one is on, a chip says so and clears it (components/Kept.tsx), and a
// list or search that leaves something out because of it says what, and where. A new filter is one more KeptFilter:
// it gets the chip and the hint from the same two components.

export interface KeptFilter<T> {
  id: string;
  /** The chip's words: "Flame Lord: Cai". */
  label: string;
  /** The same in a tight spot (the pinned row): only what was picked, "Cai". */
  short?: string;
  passes: (x: T) => boolean;
  /** Where the things it leaves out are, after "Also": "on 2 other routes", "3 as Adult". */
  where: (out: T[]) => string;
  /** Back to the default (All, Any). */
  clear: () => void;
}

/** What the filters let through, and what they leave out. */
export function sift<T>(items: T[], filters: KeptFilter<T>[]): { shown: T[]; out: T[] } {
  const shown: T[] = [], out: T[] = [];
  for (const x of items) (filters.every((f) => f.passes(x)) ? shown : out).push(x);
  return { shown, out };
}

/** The pinned row's one chip: "Cai", or "Cai +1" when more is on, and what a tap on it clears. */
export function pinOf(on: { label: string; short?: string }[]) {
  if (!on.length) return null;
  return { words: (on[0].short ?? on[0].label) + (on.length > 1 ? ` +${on.length - 1}` : ''), says: on.map((f) => f.label).join(' and ') };
}

const NAMED = 3;

/**
 * What to say about the things left out: "Also on 2 other routes: Maria, Castor and 4 more", and a way to clear every
 * filter that hides one of them (never one that hides nothing). `secret` ones (spoilers) are counted, never named.
 */
export function missOf<T extends { name: string }>(out: T[], filters: KeptFilter<T>[], secret: (x: T) => boolean = () => false) {
  const hiding = filters.map((f) => ({ f, out: out.filter((x) => !f.passes(x)) })).filter((h) => h.out.length);
  if (!hiding.length) return null;
  const names = [...new Set(out.filter((x) => !secret(x)).map((x) => x.name))].slice(0, NAMED);
  const more = out.length - names.length;
  const spoilers = `${out.length} ${out.length === 1 ? 'spoiler' : 'spoilers'}`;
  const what = !names.length ? spoilers : more ? `${names.join(', ')} and ${more} more` : names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return {
    line: `Also ${hiding.map((h) => h.f.where(h.out)).join(', and ')}: ${what}`,
    clear: () => hiding.forEach((h) => h.f.clear()),
  };
}

type Routed = { routes?: Route[] };

/**
 * What a game calls its routes, from its question: "Which Flame Lord are you playing?" is "Flame Lord".
 * Plain "Route" when the question doesn't say.
 */
export function routeNoun(question?: string) {
  return question?.match(/^Which (.{1,24}?) (?:are|is|do|did|will)\b/i)?.[1] ?? 'Route';
}
/** The game's word for a route inside a sentence: its own capitals ("Flame Lord"), but plain "route" for the default. */
export const inText = (noun: string) => (noun === 'Route' ? 'route' : noun);

/** The route a player picked, as a kept filter; null at All. `noun` is the game's own word for one ("Flame Lord"). */
export function routeFilter(route: Route | 'all', routes: { key: Route; label: string }[], noun: string, clear: () => void): KeptFilter<Routed> | null {
  if (route === 'all') return null;
  return {
    id: 'route',
    label: `${noun}: ${routes.find((r) => r.key === route)?.label ?? route}`,
    short: routes.find((r) => r.key === route)?.label,
    passes: (x) => !x.routes?.length || x.routes.includes(route),
    where: (out) => {
      const n = new Set(out.flatMap((x) => x.routes ?? []).filter((r) => r !== route)).size;
      return n === 1 ? 'on 1 other route' : `on ${n} other routes`;
    },
    clear,
  };
}
