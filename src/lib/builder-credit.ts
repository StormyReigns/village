// How a builder is credited wherever their name appears (docs/rewards.md, "Builder credit everywhere"): their name,
// their title from the role ladder (Villager to Keeper, `ROLE` in ranks.ts) and their Founding Builder number, or the
// Founder's mark. The ladder and the numbers are defined elsewhere (ranks.ts, the rewards SQL); this only says them.
// Pure, so the server, share pictures and tests can use it.

import { ROLE, keeperStars, standing, type Step } from './ranks.ts';
import { namesShown } from './credits.ts';

/** What a builder has earned: changes that reached any app (village-wide), and their marks. */
export interface BuilderRank { changes: number; founding?: number; founder?: boolean }

/** A builder as credits know them. `rank`, when the server already has it, saves a lookup. */
export interface CreditPerson { id?: string; name: string; username?: string; rank?: BuilderRank }

/** Their title on the role ladder, or null for a Villager (no change in the app yet: just their name). */
export function roleTitle(rank: BuilderRank | null | undefined): { name: string; stars: number; note: string; next?: Step; toNext: number } | null {
  const changes = rank?.changes ?? 0;
  if (changes < 1) return null;
  const { now, next } = standing(ROLE, changes);
  const stars = now.name === 'Keeper' ? keeperStars(changes) : 0;
  return { name: now.name, stars, note: now.note, next, toNext: next ? next.at - changes : 0 };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The title's tooltip: what it means, and what it takes to reach the next one. */
export function titleTip(rank: BuilderRank | null | undefined): string {
  const t = roleTitle(rank);
  if (!t) return '';
  const changes = rank?.changes ?? 0;
  const has = `${plural(changes, 'change')} in the app, across every game.`;
  if (t.next) return `${t.name}: ${has} Next: ${t.next.name} at ${t.next.at} (${t.toNext} to go). ${t.next.note.replace(/^[^.]*\.\s*/, '')}`.trim();
  // Keeper is the top: every 25 more changes adds a star.
  const toStar = 25 - ((changes - 40) % 25);
  return `${t.name}, the top title: ${has}${t.stars ? ` ${plural(t.stars, 'star')}, one for every 25 changes past 40.` : ''} ${toStar} more for the next star.`;
}

export const foundingTip = (n: number) =>
  `Founding Builder #${n}: one of the first 100 villagers whose change reached an app. Numbered for good.`;
export const FOUNDER_TIP = 'Founder: started Village. The 100 Founding Builder numbers go to the community.';

/** The marks after a name, as words: "Keeper · FB #12". Empty for a Villager with no mark. */
export function marksText(rank: BuilderRank | null | undefined): string {
  const t = roleTitle(rank);
  return [t?.name, rank?.founding ? `FB #${rank.founding}` : rank?.founder ? 'Founder' : null].filter(Boolean).join(' · ');
}

/** One builder as plain words: "Kai · Keeper · FB #12", or just "Kai". */
export function creditText(p: CreditPerson, rank = p.rank): string {
  const marks = marksText(rank);
  return marks ? `${p.name} · ${marks}` : p.name;
}

/**
 * "Built by" as plain words, for pictures (share cards, Copy as image), where nothing can be hovered: one builder is
 * "Kai · Keeper · FB #12"; several put the marks in brackets, "Kai (Keeper · FB #12), Ben (Builder) and 3 more".
 */
export function builtByText(people: CreditPerson[], rankOf: (p: CreditPerson) => BuilderRank | undefined = (p) => p.rank, max = 2): string {
  const { names, more } = namesShown(people, max);
  if (!names.length) return '';
  if (names.length === 1 && !more) return creditText(names[0], rankOf(names[0]));
  const list = names.map((p) => { const m = marksText(rankOf(p)); return m ? `${p.name} (${m})` : p.name; });
  if (more > 0) return `${list.join(', ')} and ${more} more`;
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/**
 * "Built by" words that fit in `limit` characters (a share picture's pill): two names with their marks if they fit,
 * else one with its marks and "and N more". Never cut mid-mark when a shorter wording fits.
 */
export function fitBuiltBy(people: CreditPerson[], rankOf: (p: CreditPerson) => BuilderRank | undefined = (p) => p.rank, limit = 36): string {
  const two = builtByText(people, rankOf, 2);
  if (two.length <= limit || people.length < 2) return two;
  const one = people.length === 2
    ? `${people[0].name}${marksText(rankOf(people[0])) ? ` (${marksText(rankOf(people[0]))})` : ''} and 1 more`
    : builtByText(people, rankOf, 1);
  return one;
}

/** Ranks as the server sends them to the browser: by profile id, each with its username for lookups by name. */
export type RankTable = Record<string, BuilderRank & { username?: string }>;

/** Changes per author (each published Draft is one), with Founding numbers and the Founder: the table of ranks. */
export function rankTable(rows: { author_id: string; username?: string | null }[], founding: [string, number][], founders: string[]): RankTable {
  const out: RankTable = {};
  for (const r of rows) {
    const t = out[r.author_id] ??= { changes: 0 };
    t.changes += 1;
    if (r.username) t.username = r.username;
  }
  for (const [id, n] of founding) (out[id] ??= { changes: 0 }).founding = n;
  for (const id of founders) (out[id] ??= { changes: 0 }).founder = true;
  return out;
}
