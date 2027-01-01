import type { Route } from '@/data/pages';
import type { PartyPlace } from './my-play.ts';
import type { PartyIndex } from './planner.ts';

// "Use with…" (docs/blocks/my-play.md, Build 78a): two entries a player put together, a sword with Anna. One pair is one saved thing,
// whichever side it was made from. Plain and tested (together.test.ts); kept by src/components/app/play-store.ts, and in the account by
// save_links (supabase/migrations/20270118000000_my_play_links.sql), which holds to the same rules.

/** Two entries, as "block.entry", and for which run: a route's key, or '' for every run. `a` is always the earlier of the two names. */
export interface Link { a: string; b: string; run: string; an: string; bn: string }
/** An entry as a link knows it. */
export interface Named { key: string; name: string }

/** The most a player can put together in one game (the database's own limit). */
export const MOST_LINKS = 500;
export const LINKS_FULL = `You’ve put ${MOST_LINKS} things together in this game: take some apart first.`;

export const linkOf = (x: Named, y: Named, run: string): Link => {
  const [a, b] = x.key < y.key ? [x, y] : [y, x];
  return { a: a.key, b: b.key, run, an: a.name, bn: b.name };
};
export const linkId = (l: Pick<Link, 'a' | 'b' | 'run'>) => `${l.a}|${l.b}|${l.run}`;
/** Back from its id, for one that's gone and only has to be taken out of the account. */
export function linkFrom(id: string): Pick<Link, 'a' | 'b' | 'run'> {
  const [a, b, run = ''] = id.split('|');
  return { a, b, run };
}

/** Links as stored here or answered by the account, by id; whatever isn't one is left out. */
export function readLinks(raw: unknown): Map<string, Link> {
  const out = new Map<string, Link>();
  for (const x of Array.isArray(raw) ? raw : []) {
    const l = x as Partial<Link> | null;
    if (!l || typeof l.a !== 'string' || typeof l.b !== 'string' || !l.a.includes('.') || !l.b.includes('.') || l.a === l.b) continue;
    const link = linkOf({ key: l.a, name: String(l.an ?? '') }, { key: l.b, name: String(l.bn ?? '') }, typeof l.run === 'string' ? l.run : '');
    out.set(linkId(link), link);
  }
  return out;
}

/** Whether a link counts for the picked route: one for every run always does, and with All picked they all do. */
export const inRun = (run: string, route: Route | 'all') => run === '' || route === 'all' || run === route;

/** The Blocks an entry of this Block can be used with: the others that the same Planner picks from. */
export const goWith = (places: PartyPlace[], block: string) => [...new Set(places.filter((p) => p.uses.includes(block)).flatMap((p) => p.uses))].filter((b) => b !== block);

/** Who and what each entry is with, once each, by its key. */
export function withWhom(links: Iterable<Link>, route: Route | 'all'): Map<string, Named[]> {
  const out = new Map<string, Named[]>();
  const put = (key: string, other: Named) => {
    const had = out.get(key);
    if (!had) out.set(key, [other]); else if (!had.some((o) => o.key === other.key)) had.push(other);
  };
  for (const l of links) if (inRun(l.run, route)) { put(l.a, { key: l.b, name: l.bn }); put(l.b, { key: l.a, name: l.an }); }
  return out;
}

/** The same for gear planned in a party, by the unit's name: ["Anna", [the sword]]. */
export function gearOf(index: PartyIndex | null, runs: string[]): Map<string, Named[]> {
  const out = new Map<string, Named[]>();
  for (const run of runs) {
    const here = index?.byRoute[run];
    for (const [key, who] of Object.entries(here?.items ?? {})) for (const n of who) {
      const name = here!.names?.[key], had = out.get(n) ?? [];
      if (name && !had.some((x) => x.key === key)) out.set(n, [...had, { key, name }]);
    }
  }
  return out;
}

/** The picker's order: who's in the party first, then what you have, then the rest; on this route before off it; by name. */
export interface Pickable { name: string; party: boolean; have: boolean; here: boolean }
const rank = (p: Pickable) => (p.here ? 0 : 4) + (p.party ? 0 : p.have ? 1 : 2);
export const likely = (x: Pickable, y: Pickable) => rank(x) - rank(y) || x.name.localeCompare(y.name);
