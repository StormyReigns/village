import type { Entry, EntryContent, FieldDef } from '../data/pages/types.ts';
import { tagsOf } from './tags.ts';

// "Goes well with" (docs/blocks/entry-links.md): the entries of a Block that share the most values of a tag with this
// one, for its card. A setting on the tag (`pairs` in FieldDef), worked out on the card from the Block's own entries.

export interface Pair { entry: Entry; /** What both have, in this entry's order and spelling. */ shared: string[] }

/** How many show on a card before "See all". */
export const PAIRS_SHOWN = 4;

const low = (s: string) => s.trim().toLowerCase();

/**
 * Who goes well with an entry: only those with the same `same` value when it's set, the ones the player has ticked first,
 * then by how much they share, then in the Block's order. Sharing a single thing counts only while few share more.
 */
export function pairsFor(me: EntryContent, entries: Entry[], f: Pick<FieldDef, 'key' | 'pairs'>, has: (e: Entry) => boolean = () => false): Pair[] {
  const mine = tagsOf(me, f.key), same = f.pairs?.same;
  const home = same ? tagsOf(me, same).map(low) : [];
  if (!mine.length || (same && !home.length)) return [];
  const all = entries.filter((e) => !e.header && !e.spoiler && low(e.name) !== low(me.name)
    && (!same || tagsOf(e, same).some((v) => home.includes(low(v)))))
    .map((entry) => { const theirs = new Set(tagsOf(entry, f.key).map(low)); return { entry, shared: mine.filter((v) => theirs.has(low(v))) }; })
    .filter((p) => p.shared.length > 0);
  const close = all.filter((p) => p.shared.length > 1);
  return (close.length >= PAIRS_SHOWN ? close : all)
    .map((p) => ({ p, had: has(p.entry) ? 1 : 0 }))
    .sort((a, b) => b.had - a.had || b.p.shared.length - a.p.shared.length).map((x) => x.p);
}

/** What they share, short enough for a row: "Electronics, Rides and 2 more". */
export function sharedText(shared: string[]): string {
  if (shared.length <= 3) return shared.length < 2 ? shared.join('') : `${shared.slice(0, -1).join(', ')} and ${shared.at(-1)}`;
  return `${shared.slice(0, 2).join(', ')} and ${shared.length - 2} more`;
}

/** What everyone in a group has of a tag, in the first one's order and spelling. */
export function allShare(group: EntryContent[], key: string): string[] {
  const rest = group.slice(1).map((e) => new Set(tagsOf(e, key).map(low)));
  return group.length ? tagsOf(group[0], key).filter((v) => rest.every((r) => r.has(low(v)))) : [];
}

export interface Suited { /** Which row it is, in the Block the tag shows. */ row: number; /** Who it suits, by place in the group. */ who: number[]; /** The values it goes by. */ as: string[] }

/**
 * What suits a group, from the Block their tag shows (`byValue`: the rows with each value, in lowercase): whatever suits
 * the most of them first, then whatever goes by more of what they have. Nothing that suits only one of several.
 */
export function suitsGroup(group: EntryContent[], key: string, byValue: Record<string, number[]>): Suited[] {
  const rows = new Map<number, Suited>();
  group.forEach((e, who) => {
    for (const v of tagsOf(e, key)) for (const row of byValue[low(v)] ?? []) {
      const s = rows.get(row) ?? { row, who: [], as: [] };
      if (!s.who.includes(who)) s.who.push(who);
      if (!s.as.some((x) => low(x) === low(v))) s.as.push(v);
      rows.set(row, s);
    }
  });
  return [...rows.values()].filter((s) => s.who.length > 1 || group.length < 2)
    .sort((a, b) => b.who.length - a.who.length || b.as.length - a.as.length || a.row - b.row);
}

/** "Pikachu, Raichu and Minun". */
export const andNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
