import type { Block, Entry, Page, Route } from '@/data/pages';
import { onRoute } from './app-search.ts';
import { tickPrefix } from './entry-links.ts';
import { hasTag } from './tags.ts';
import type { Named } from './together.ts';
import { partySize, plannerRosters, removeMember, slotCount, slotsOf, type Build, type PartyIndex, type PartyIndexRoute, type Plan } from './planner.ts';

// My play (docs/blocks/my-play.md, Builds 73 and 78a): what an entry can be marked as when it's held, in every game: "I have it" (the
// same ticks as before: an item's Got it, a unit's Recruited), "In my party", for a unit on a Planner's roster, and "Use with…" another
// entry (together.ts). Plain and tested (my-play.test.ts); the device and the account are play-store.ts and
// party-store.ts in src/components/app.

type TickBlock = Pick<Block, 'id' | 'type' | 'fields' | 'look'>;

/** The tick "I have it" sets, or undefined where an entry has none. A Checklist's rows have their own box, and no hold. */
export function haveKey(block: TickBlock, entryId: string): string | undefined {
  const start = block.type === 'checklist' ? undefined : tickPrefix(block);
  return start && start + entryId;
}

/** A gear slot, as a Page away from the Planner needs it. */
export interface PlaceSlot { key: string; from: string; count: number; tag?: { key: string; values: string[] } }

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
  /** The Blocks it picks from: the roster, its classes and what its gear comes from. Entries of two of them can be used together. */
  uses: string[];
  /** The Classes Block its class steps come from. */
  classes?: string;
  slots: PlaceSlot[];
}

/** Every Planner of the game with a roster. */
export function partyPlaces(gameId: string, pages: Page[]): PartyPlace[] {
  return pages.flatMap((page) => {
    const rosters = page.blocks.some((b) => b.type === 'planner' && b.planSetup?.roster) ? plannerRosters(pages, page) : {};
    return page.blocks.flatMap((b) => {
      const r = rosters[b.id];
      if (!r) return [];
      const slots = slotsOf(b.planSetup).filter((s) => r.slots?.[s.key]).map((s) => ({ key: s.key, from: s.from, count: slotCount(s), ...(s.tag?.values.length ? { tag: s.tag } : {}) }));
      return [{ planner: b.id, page: page.id, href: `/g/${gameId}/${page.id}`, roster: r.block.id, size: partySize(b.planSetup), byRoute: Boolean(b.byRoute),
        uses: [...new Set([r.block.id, ...(r.classes ? [r.classes.block.id] : []), ...slots.map((s) => s.from)])], ...(r.classes ? { classes: r.classes.block.id } : {}), slots }];
    });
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
  /** It can be put with another entry: a Planner picks from its Block, or it's with one already. */
  uses: boolean;
  /** What it's been put with, and a unit's planned gear. */
  ties: Named[];
}

/** Whether there's anything to change from here, so holding it opens a menu. */
export const holds = (m: Marks) => m.have !== undefined || m.joins || m.uses;
/** Whether it's marked as anything. */
export const marked = (m: Marks) => Boolean(m.have || m.party.length || m.who.length || m.ties.length);
/** What the hint says a hold is for: the first thing the entry's menu offers. */
export const holdWords = (m: Marks) => (m.have !== undefined ? 'Hold to say you have it' : m.joins ? 'Hold to add to your party' : 'Hold to use it with another');
/** Everything it's with, named once each: put together, or planned in a party. */
export const withNames = (m: Marks) => [...new Set([...m.who, ...m.ties.map((t) => t.name)])].filter(Boolean);

export const NO_PARTY: PartyIndexRoute = { members: [], items: {}, bands: {} };

/** The parties looked at, by the plan's key, with whose run each is: the picked route's, or every route's with All picked. */
export const runsSeen = (route: Route | 'all', routes: { key: Route; label: string }[]): [string, string][] =>
  (route !== 'all' && routes.length ? [[route, '']] : [['', ''], ...routes.map((r): [string, string] => [r.key, r.label])]);

/** An entry's place in the parties kept on this device: the picked route's, or every route's with All picked. */
export function partyMarks(index: PartyIndex | null, key: string, route: Route | 'all', routes: { key: Route; label: string }[]): Pick<Marks, 'party' | 'who'> {
  if (!index) return { party: [], who: [] };
  const party: string[] = [], who = new Set<string>();
  for (const [k, label] of runsSeen(route, routes)) {
    const here = index.byRoute[k];
    if (here?.members.includes(key)) party.push(label);
    for (const n of here?.items[key] ?? []) who.add(n);
  }
  return { party, who: [...who] };
}

export const some = (names: string[]) => names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');

/** The card's one quiet line, in parts: what it says, and whether it's about the party (that part opens the plan). */
export function markWords(m: Marks): { text: string; party: boolean }[] {
  const runs = m.party.filter(Boolean), names = withNames(m);
  return [
    ...(m.have ? [{ text: 'You have it', party: false }] : []),
    ...(m.party.length ? [{ text: `In your party${runs.length ? ` (${some(runs)})` : ''}`, party: true }] : []),
    ...(names.length ? [{ text: `With ${some(names)}`, party: m.who.length > 0 }] : []),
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
/** `slots`: the Planner's own today. Someone put back brings only gear those take: the account refuses a slot that's gone once it isn't saved there. */
export function setInSaved(party: SavedMember[], card: string, on: boolean, size: number, left?: { at: number; member: SavedMember }, slots?: PlaceSlot[]) {
  const at = party.findIndex((m) => m.card === card);
  if (on === at >= 0) return { party };
  if (!on) return { party: party.filter((m) => m.card !== card), left: { at, member: party[at] } };
  if (party.length >= size) return { party, full: true };
  const next = [...party];
  next.splice(left ? left.at : next.length, 0, left ? todays(left.member, slots) : { card });
  return { party: next };
}

function todays(member: SavedMember, slots?: PlaceSlot[]): SavedMember {
  if (!slots || !Array.isArray(member.gear)) return member;
  const { gear, ...rest } = member, left = (gear as { slot?: unknown }[]).filter((g) => slots.some((s) => s.key === g?.slot));
  return { ...rest, card: member.card, ...(left.length ? { gear: left } : {}) };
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
  const here = { ...was, members, ...(on ? { items: put(was.items, left?.items), bands: put(was.bands, left?.bands) } : { items: items.next, bands: bands.next }) };
  return { index: { href: index?.href ?? href, byRoute: { ...index?.byRoute, [run]: here } }, left: { items: items.had, bands: bands.had } };
}

// ------------------------------------------------------------------ A party member's gear, from another Page

/** The slots an item can go in: they draw from its Block, and it has a tag they ask for. */
export const slotsFor = (place: PartyPlace, block: string, item: Pick<Entry, 'categories'>) =>
  place.slots.filter((s) => s.from === block && (!s.tag || s.tag.values.some((v) => hasTag(item, s.tag!.key, v))));

/** Gear with an item in the first slot with room, or out of every slot it's in. Null when there's no room for it, or it wasn't there. */
function gearWith(gear: Record<string, string[]>, slots: PlaceSlot[], item: string, on: boolean): Record<string, string[]> | null {
  const has = Object.keys(gear).filter((k) => gear[k].includes(item));
  if (!on) return has.length ? Object.fromEntries(Object.entries(gear).map(([k, v]) => [k, v.filter((x) => x !== item)] as const).filter(([, v]) => v.length)) : null;
  if (has.length) return gear;
  const slot = slots.find((s) => (gear[s.key]?.length ?? 0) < s.count);
  return slot ? { ...gear, [slot.key]: [...(gear[slot.key] ?? []), item] } : null;
}

/** A plan with an item in a member's gear, or out of it. Null when it can't be: they aren't in it, or there's no room. */
export function gearInPlan<P extends Plan>(plan: P, unit: string, slots: PlaceSlot[], item: string, on: boolean): P | null {
  if (!plan.party.includes(unit)) return null;
  const build = plan.builds?.[unit], was = build?.gear ?? {}, gear = gearWith(was, slots, item, on);
  return gear && (gear === was ? plan : { ...plan, builds: { ...plan.builds, [unit]: { ...build, gear } } });
}

/** The same for a plan as the account stores it. */
export function gearInSaved(party: SavedMember[], unit: string, slots: PlaceSlot[], item: string, on: boolean): SavedMember[] | null {
  const member = party.find((m) => m.card === unit);
  if (!member) return null;
  const rows = (Array.isArray(member.gear) ? member.gear : []) as { slot: string; cards: string[] }[];
  const was = Object.fromEntries(rows.filter((r) => typeof r?.slot === 'string' && Array.isArray(r.cards)).map((r) => [r.slot, r.cards]));
  const gear = gearWith(was, slots, item, on);
  if (!gear || gear === was) return gear && party;
  const next: SavedMember = { ...member, gear: Object.entries(gear).map(([slot, cards]) => ({ slot, cards })) };
  if (!Object.keys(gear).length) delete next.gear;
  return party.map((m) => (m === member ? next : m));
}

/** A class step taken out from another Page, kept so Undo puts it back as it was: its tier, and whether it was reached. */
export interface TakenStep { band: string; done?: boolean }

/** A plan without a member's class, or with it back (`left`). Null when it isn't in it, or its tier has another one by now. */
export function classInPlan<P extends Plan>(plan: P, unit: string, id: string, left?: TakenStep): { plan: P; left: TakenStep } | null {
  const build = plan.builds?.[unit], classes = { ...build?.classes };
  if (left) {
    if (!plan.party.includes(unit) || classes[left.band]) return null;
    classes[left.band] = { id, ...(left.done ? { done: true } : {}) };
  } else {
    const band = Object.keys(classes).find((b) => classes[b].id === id);
    if (!band) return null;
    left = { band, ...(classes[band].done ? { done: true } : {}) };
    delete classes[band];
  }
  return { plan: { ...plan, builds: { ...plan.builds, [unit]: { ...build, classes } } }, left };
}

/** The same for a plan as the account stores it. */
export function classInSaved(party: SavedMember[], unit: string, card: string, left?: TakenStep): { party: SavedMember[]; left: TakenStep } | null {
  const member = party.find((m) => m.card === unit), was = (Array.isArray(member?.classes) ? member.classes : []) as { band: string; card: string; done?: boolean }[];
  const step = was.find((s) => (left ? s.band === left.band : s.card === card));
  if (!member || Boolean(step) === Boolean(left)) return null;
  const classes = left ? [...was, { band: left.band, card, ...(left.done ? { done: true } : {}) }] : was.filter((s) => s !== step), next: SavedMember = { ...member, classes };
  if (!classes.length) delete next.classes;
  return { party: party.map((m) => (m === member ? next : m)), left: left ?? { band: step!.band, ...(step!.done ? { done: true } : {}) } };
}

/** The index with an item planned for someone, or not any more. */
export function itemInIndex(index: PartyIndex, run: string, item: Named, unit: string, on: boolean): PartyIndex {
  const was = index.byRoute[run] ?? NO_PARTY, others = (was.items[item.key] ?? []).filter((n) => n !== unit), names = on ? [...others, unit] : others;
  const items = { ...was.items, [item.key]: names };
  if (!names.length) delete items[item.key];
  return { ...index, byRoute: { ...index.byRoute, [run]: { ...was, items, ...(on ? { names: { ...was.names, [item.key]: item.name } } : {}) } } };
}
