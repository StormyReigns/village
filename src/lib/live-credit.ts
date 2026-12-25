// Builder credit from what's live (Build 7, docs/rewards.md "Credit from what's live"): entries a builder added
// that are still in the app, fixes of theirs that still show, and credit from others (yes votes from other people,
// answers that became entries, and from Build 39 replies that helped in a game's Help posts). Counted by the database (builder_credit and entry_credit,
// 20261219300000_builder_credit.sql); the wording, the order and the packing are here so they can be tested.

import type { Credit } from './just-built.ts';

/** What a builder has to show, in one game or added up. */
export interface LiveCount { entries: number; fixes: number; confirmed: number; answers: number; /** Replies in Help posts that others said helped, or marked best. */ helpful: number; week: number }

/** One builder on a Builders page. */
export interface LiveBuilder extends LiveCount, Credit {
  id: string; avatar?: string | null; moderator?: boolean; founding?: number; founder?: boolean;
}

export const NONE: LiveCount = { entries: 0, fixes: 0, confirmed: 0, answers: 0, helpful: 0, week: 0 };

/** Credit from others counts most: a yes vote, an answer or a helpful reply (once, however many it helped) is worth two of your own entries or fixes. */
export const creditScore = (c: LiveCount) => c.entries + c.fixes + 2 * (c.confirmed + c.answers + c.helpful);

/** A game's builders, the most credit first; then the most built; then A to Z. Moderators aren't treated differently. */
export function rankBuilders<T extends LiveBuilder>(list: T[]): T[] {
  return [...list].sort((a, b) => creditScore(b) - creditScore(a) || (b.entries + b.fixes) - (a.entries + a.fixes) || a.name.localeCompare(b.name));
}

/** Counts added up (a profile's games, a game's builders). */
export function addUp(rows: LiveCount[]): LiveCount {
  return rows.reduce((t, r) => ({
    entries: t.entries + r.entries, fixes: t.fixes + r.fixes, confirmed: t.confirmed + r.confirmed, answers: t.answers + r.answers, helpful: t.helpful + r.helpful, week: t.week + r.week,
  }), NONE);
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** "12 entries live", "34 fixes live": only the ones that aren't zero. */
export function builtParts(c: Pick<LiveCount, 'entries' | 'fixes'>): string[] {
  return [
    ...(c.entries ? [count(c.entries, 'entry live', 'entries live')] : []),
    ...(c.fixes ? [count(c.fixes, 'fix live', 'fixes live')] : []),
  ];
}

/** "12 entries live · 34 fixes live", or '' with nothing live. */
export const builtWords = (c: Pick<LiveCount, 'entries' | 'fixes'>) => builtParts(c).join(' · ');

/** Credit from others, short, for a Builders page row: "3 confirmed by others", "1 answer became an entry". */
export function fromOthersParts(c: Pick<LiveCount, 'confirmed' | 'answers' | 'helpful'>): string[] {
  return [
    ...(c.confirmed ? [`${c.confirmed.toLocaleString('en-US')} confirmed by others`] : []),
    ...(c.answers ? [count(c.answers, 'answer became an entry', 'answers became entries')] : []),
    ...(c.helpful ? [count(c.helpful, 'helpful answer', 'helpful answers')] : []),
  ];
}

/** A Builders page row's line: what they built, then credit from others. */
export const rowWords = (c: LiveCount) => [...builtParts(c), ...fromOthersParts(c)].join(' · ');

/** The ones who built something: someone who has only answered in the forum is credited, but isn't counted in "Built by". */
export const buildersOf = <T extends LiveCount>(list: T[]) => list.filter((b) => b.entries + b.fixes + b.confirmed + b.answers > 0);

/** "Built by 1 builder", "Built by 12 builders". */
export const builtByCount = (n: number) => `Built by ${count(n, 'builder', 'builders')}`;

/** "3 changes live this week" (new entries and fixes, the last 7 days). */
export const weekWords = (n: number) => `${count(n, 'change', 'changes')} live this week`;

/** "Founding Builder spots left: 88 of 100", or null once they're all taken (or before there's a count). */
export function foundingLeft(spots: { taken: number; of: number } | null | undefined): string | null {
  if (!spots) return null;
  const left = Math.max(0, spots.of - spots.taken);
  return left > 0 ? `Founding Builder spots left: ${left} of ${spots.of}` : null;
}

/** An entry's credit line: who added it, the fixers to name and the rest ("and 2 others"). Two fixers are both named. */
export function entryCreditParts(added: Credit | null | undefined, fixed: Credit[]): { added: Credit | null; fixed: Credit[]; others: Credit[] } | null {
  if (!added && !fixed.length) return null;
  const named = fixed.length <= 2 ? fixed : fixed.slice(0, 1);
  return { added: added ?? null, fixed: named, others: fixed.slice(named.length) };
}

/** The same in words: "Added by Alex · fixed by Sam and 2 others". */
export function entryCreditWords(added: Credit | null | undefined, fixed: Credit[]): string {
  const p = entryCreditParts(added, fixed);
  if (!p) return '';
  const fixers = p.others.length
    ? `${p.fixed.map((f) => f.name).join(', ')} and ${count(p.others.length, 'other', 'others')}`
    : p.fixed.map((f) => f.name).join(' and ');
  const parts = [...(p.added ? [`Added by ${p.added.name}`] : []), ...(fixers ? [`${p.added ? 'fixed' : 'Fixed'} by ${fixers}`] : [])];
  return parts.join(' · ');
}

/** Entry credit as sent to the browser: each person once, and per entry [who added it, who fixed it]. */
export interface PackedEntryCredit { people: Record<string, Credit>; entries: Record<string, [string | null, string[]]> }

/** One entry's credit, unpacked: [who added it, who fixed it, latest first]. */
export function unpackEntry(packed: PackedEntryCredit | null | undefined, cardId: string | undefined): { added: Credit | null; fixed: Credit[] } | null {
  const row = cardId ? packed?.entries[cardId] : undefined;
  if (!row || !packed) return null;
  const who = (id: string) => packed.people[id] ?? { id, name: 'a villager' };
  return { added: row[0] ? who(row[0]) : null, fixed: row[1].map(who) };
}

/** Everyone credited on these entries, for a Block or a share picture: whoever is on the most entries first. */
export function builtByOf(packed: PackedEntryCredit | null | undefined, cardIds: Iterable<string>): Credit[] {
  if (!packed) return [];
  const tally = new Map<string, number>();
  for (const id of cardIds) {
    const row = packed.entries[id];
    if (!row) continue;
    for (const p of new Set([...(row[0] ? [row[0]] : []), ...row[1]])) tally.set(p, (tally.get(p) ?? 0) + 1);
  }
  return [...tally].sort((a, b) => b[1] - a[1]).map(([id]) => packed.people[id] ?? { id, name: 'a villager' });
}

/** This week's builders across games: each person once, their week added up, the most first. */
export function weekTop<T extends LiveBuilder>(games: T[][], n = 6): (T & { games: number })[] {
  const by = new Map<string, T & { games: number }>();
  for (const list of games) for (const b of list) {
    if (!b.week) continue;
    const had = by.get(b.id);
    by.set(b.id, had ? { ...had, week: had.week + b.week, games: had.games + 1 } : { ...b, games: 1 });
  }
  return [...by.values()].sort((a, b) => b.week - a.week || a.name.localeCompare(b.name)).slice(0, n);
}

/**
 * What each builder built, for the Builders page (Build 23): the entries they added, then the ones whose fixes of
 * theirs still show, each entry once, at most `max` per builder. `entries` names each card still in the app (cards
 * not in it are skipped).
 */
export function builtEntries<E>(packed: PackedEntryCredit | null | undefined, entries: Map<string, E>, max = 3): Map<string, { items: E[]; more: number }> {
  const added = new Map<string, E[]>(), fixed = new Map<string, E[]>();
  const push = (m: Map<string, E[]>, who: string, e: E) => { const l = m.get(who); if (l) l.push(e); else m.set(who, [e]); };
  for (const [card, [adder, fixers]] of Object.entries(packed?.entries ?? {})) {
    const e = entries.get(card);
    if (!e) continue;
    if (adder) push(added, adder, e);
    for (const f of new Set(fixers)) if (f !== adder) push(fixed, f, e);
  }
  const out = new Map<string, { items: E[]; more: number }>();
  for (const who of new Set([...added.keys(), ...fixed.keys()])) {
    const all = [...(added.get(who) ?? []), ...(fixed.get(who) ?? [])];
    out.set(who, { items: all.slice(0, max), more: Math.max(0, all.length - max) });
  }
  return out;
}
