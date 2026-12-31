import type { Block, Entry, Page, Route } from '@/data/pages';
import { onRoute } from './app-search.ts';
import { tickPrefix } from './entry-links.ts';
import { partySize, plannerRosters, removeMember, type Build, type PartyIndex, type PartyIndexRoute, type Plan } from './planner.ts';

// My play (docs/blocks/my-play.md, Build 73): what an entry can be marked as when it's held, in every game. Two marks today: "I have
// it" (the same ticks as before: an item's Got it, a unit's Recruited) and "In my party", for a unit on a Planner's roster. Plain and
// tested (my-play.test.ts); the device and the account are src/components/app/party-store.ts.

type TickBlock = Pick<Block, 'id' | 'type' | 'fields' | 'look'>;

/** The tick "I have it" sets, or undefined where an entry has none. A Checklist's rows have their own box, and no hold. */
export function haveKey(block: TickBlock, entryId: string): string | undefined {
  const start = block.type === 'checklist' ? undefined : tickPrefix(block);
  return start && start + entryId;
}

/** A Planner a unit can be put in from anywhere in the game: small enough for every Page to carry. */
export interface PartyPlace {
  planner: string;
  /** The Page it's on, and its address. */
  page: string; href: string;
  /** The Characters Block it picks from. */
  roster: string;
  size: number;
  /** A party for each route. */
  byRoute: boolean;
}

/** Every Planner of the game with a roster. */
export function partyPlaces(gameId: string, pages: Page[]): PartyPlace[] {
  return pages.flatMap((page) => {
    const rosters = page.blocks.some((b) => b.type === 'planner' && b.planSetup?.roster) ? plannerRosters(pages, page) : {};
    return page.blocks.flatMap((b) => (rosters[b.id] ? [{ planner: b.id, page: page.id, href: `/g/${gameId}/${page.id}`, roster: rosters[b.id].block.id, size: partySize(b.planSetup), byRoute: Boolean(b.byRoute) }] : []));
  });
}

/** One party a unit could be in: the plan's key ('' in a game without routes) and whose run it is. */
export interface Run { key: string; label?: string }

/** The parties an entry can join: the picked route's, or, with All picked (or one it doesn't join on), each route's it joins on. */
export function runsFor(place: PartyPlace, entry: Pick<Entry, 'routes' | 'header'>, route: Route | 'all', routes: { key: Route; label: string }[]): Run[] {
  if (entry.header) return [];
  if (!place.byRoute || !routes.length) return [{ key: '' }];
  const all = routes.filter((r) => onRoute(entry, r.key)).map((r) => ({ key: r.key as string, label: r.label }));
  const here = all.filter((r) => r.key === route);
  return here.length ? here : all;
}

/** What an entry is marked as. `have`: undefined where it can't be ticked. */
export interface Marks {
  have?: boolean;
  /** It can be put in a party from here. */
  joins: boolean;
  /** The parties it's in, by whose run it is ('' without routes). */
  party: string[];
  /** Who it's planned for (an item): "With Anna". */
  who: string[];
}

export const NO_PARTY: PartyIndexRoute = { members: [], items: {}, bands: {} };

/** An entry's place in the parties kept on this device: the picked route's, or every route's with All picked. */
export function partyMarks(index: PartyIndex | null, key: string, route: Route | 'all', routes: { key: Route; label: string }[]): Pick<Marks, 'party' | 'who'> {
  if (!index) return { party: [], who: [] };
  const look = route !== 'all' && routes.length ? [[route as string, ''] as const] : [['', ''] as const, ...routes.map((r) => [r.key as string, r.label] as const)];
  const party: string[] = [], who = new Set<string>();
  for (const [k, label] of look) {
    const here = index.byRoute[k];
    if (here?.members.includes(key)) party.push(label);
    for (const n of here?.items[key] ?? []) who.add(n);
  }
  return { party, who: [...who] };
}

const some = (names: string[]) => names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');

/** The card's one quiet line, in parts: what it says, and whether it's about the party (that part opens the plan). */
export function markWords(m: Marks): { text: string; party: boolean }[] {
  const runs = m.party.filter(Boolean);
  return [
    ...(m.have ? [{ text: 'You have it', party: false }] : []),
    ...(m.party.length ? [{ text: `In your party${runs.length ? ` (${some(runs)})` : ''}`, party: true }] : []),
    ...(m.who.length ? [{ text: `With ${some(m.who)}`, party: true }] : []),
  ];
}

// ------------------------------------------------------------------ In and out of a party, from another Page

/** What taking a unit out would lose, kept so putting them back puts it all back: their place, their build, and who their gear and
 *  classes were noted for. */
export interface Left { at: number; build?: Build; items?: string[]; bands?: string[] }

/** The plan as it's stored, with a unit in or out. Nothing else in it is looked at or tidied: this Page doesn't have the classes and
 *  items to judge the rest by, and a build it can't read must not be lost. */
export function setInPlan<P extends Plan>(plan: P, id: string, on: boolean, size: number, left?: Left): { plan: P; left?: Left; full?: boolean } {
  const at = plan.party.indexOf(id);
  if (on === at >= 0) return { plan };
  if (!on) return { plan: { ...plan, builds: undefined, ...removeMember(plan, id) }, left: { at, build: plan.builds?.[id] } };
  if (plan.party.length >= size) return { plan, full: true };
  const party = [...plan.party];
  party.splice(left ? left.at : party.length, 0, id);
  return { plan: { ...plan, party, ...(left?.build ? { builds: { ...plan.builds, [id]: left.build } } : {}) } };
}

/** The same for a plan as the account stores it (toSaved in planner.ts): cards, each with its own classes and gear. */
export interface SavedMember { card: string; [more: string]: unknown }
export function setInSaved(party: SavedMember[], card: string, on: boolean, size: number, left?: { at: number; member: SavedMember }) {
  const at = party.findIndex((m) => m.card === card);
  if (on === at >= 0) return { party };
  if (!on) return { party: party.filter((m) => m.card !== card), left: { at, member: party[at] } };
  if (party.length >= size) return { party, full: true };
  const next = [...party];
  next.splice(left ? left.at : next.length, 0, left?.member ?? { card });
  return { party: next };
}

/** The index other Pages read their marks from, with a unit in or out of one party. */
export function setInIndex(index: PartyIndex | null, href: string, run: string, key: string, name: string, on: boolean, left?: Left): { index: PartyIndex; left: Pick<Left, 'items' | 'bands'> } {
  const was = index?.byRoute[run] ?? NO_PARTY;
  const members = on ? (was.members.includes(key) ? was.members : [...was.members, key]) : was.members.filter((m) => m !== key);
  const drop = (from: Record<string, string[]> = {}) => {
    const had = Object.keys(from).filter((k) => from[k].includes(name));
    return { had, next: Object.fromEntries(Object.entries(from).map(([k, n]) => [k, n.filter((x) => x !== name)] as const).filter(([, n]) => n.length)) };
  };
  const put = (from: Record<string, string[]> = {}, keys: string[] = []) => keys.reduce((o, k) => ({ ...o, [k]: [...(o[k] ?? []).filter((n) => n !== name), name] }), from);
  const items = drop(was.items), bands = drop(was.bands);
  const here = on ? { members, items: put(was.items, left?.items), bands: put(was.bands, left?.bands) } : { members, items: items.next, bands: bands.next };
  return { index: { href: index?.href ?? href, byRoute: { ...index?.byRoute, [run]: here } }, left: { items: items.had, bands: bands.had } };
}
