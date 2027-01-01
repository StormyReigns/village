import type { Build, Plan, PlanSlot, StepAt } from './planner.ts';
import type { Link, Named } from './together.ts';
import { inRun } from './together.ts';

// The Planner's cards (docs/blocks/planner.md, "Cards"; Build 78b): what a party member's card shows, worked out from their plan and
// from what was put with them anywhere in the app ("Use with…", together.ts). Plain and tested (plan-cards.test.ts).

/** What a build has places for: a class for each tier, and gear slots. Things are known by "block.entry". */
export interface Places {
  /** A class's tier, or undefined for anything that isn't one of the Planner's classes. */
  bandOf: (key: string) => string | undefined;
  slots: { slot: PlanSlot; count: number; fits: (key: string) => boolean }[];
}
const idOf = (key: string) => key.slice(key.indexOf('.') + 1);

/**
 * A member's plan with what they were put with elsewhere in it: a class where that tier has none yet, an item where a slot that takes it
 * has room. `also`: the rest, which has no place of its own. The plan itself isn't changed, and what's in it always comes first; with
 * nothing to add it's the very same build.
 */
export function fillBuild(build: Build, ties: Named[], places: Places): { build: Build; also: Named[] } {
  let classes = build.classes, gear = build.gear;
  const also: Named[] = [];
  for (const t of ties) {
    const id = idOf(t.key), band = places.bandOf(t.key), fits = places.slots.filter((s) => s.fits(t.key));
    if (band) {
      if (classes?.[band]?.id === id) continue;
      if (!classes?.[band]) { classes = { ...classes, [band]: { id } }; continue; }
    } else if (fits.length) {
      if (fits.some((s) => gear?.[s.slot.key]?.includes(id))) continue;
      const room = fits.find((s) => (gear?.[s.slot.key]?.length ?? 0) < s.count);
      if (room) { gear = { ...gear, [room.slot.key]: [...(gear?.[room.slot.key] ?? []), id] }; continue; }
    }
    also.push(t);
  }
  return { build: classes === build.classes && gear === build.gear ? build : { ...build, ...(classes ? { classes } : {}), ...(gear ? { gear } : {}) }, also };
}

/**
 * The links between two things that go. Taken apart: every one that counts for the picked run, one made for every run too, since it's one
 * saved thing and it's what they tapped. Only replaced by another (a class for the same tier): just this run's own, so a pick on one route
 * changes nothing on the others; one for every run stays, and is listed under "Also with" here.
 */
export function linksToDrop(links: Iterable<Link>, pair: Pick<Link, 'a' | 'b'>, how: { apart: Parameters<typeof inRun>[1] } | { replacedIn: string }): Link[] {
  return [...links].filter((l) => l.a === pair.a && l.b === pair.b && ('apart' in how ? inRun(l.run, how.apart) : l.run === how.replacedIn));
}

/** The plan with every member's card as it's shown, so what's shared is what the player sees. The same plan when nothing was added. */
export function wholePlan(plan: Plan, shown: (id: string) => Build): Plan {
  const builds = { ...plan.builds };
  let more = false;
  for (const id of plan.party) {
    const b = shown(id);
    if (b === plan.builds?.[id] || !(Object.keys(b.classes ?? {}).length || Object.keys(b.gear ?? {}).length)) continue;
    builds[id] = b;
    more = true;
  }
  return more ? { ...plan, builds } : plan;
}

/** The tier whose class a card shows: the next one to reach, else the last one reached. Undefined with none planned. */
export const bandShown = (build: Build, bands: string[]): string | undefined =>
  bands.find((b) => build.classes?.[b] && !build.classes[b].done) ?? [...bands].reverse().find((b) => build.classes?.[b]);
/** The next tier to pick a class for: the first empty one after the last that's planned. */
export function bandToPick(build: Build, bands: string[]): string | undefined {
  const last = bands.findLastIndex((b) => build.classes?.[b]);
  return bands.slice(last + 1).find((b) => !build.classes?.[b]);
}

/** A card's one line: what to do next. `tick`: it can be ticked off right there. */
export interface Line { kind: 'recruit' | 'gear' | 'class' | 'pick' | 'start' | 'done'; title: string; note?: string; tick: boolean; slot?: string; id?: string; band?: string }

/** `bands`: the tiers there are to pick from (spoilers left out unless they're shown). `room`: whether a gear slot has room. */
export function lineFor(step: StepAt, build: Build, bands: string[], gear: { slots: number; room: boolean }): Line | null {
  if (step.kind === 'recruit') return { kind: 'recruit', title: 'Recruit', note: step.text, tick: true };
  if (step.kind === 'gear') return { kind: 'gear', title: `Get: ${step.name}`, note: step.note || undefined, tick: true, slot: step.slot, id: step.id };
  if (step.kind === 'class') return { kind: 'class', title: `Next class: ${step.name}`, note: step.note, tick: true, band: step.band, id: step.id };
  const some = Object.keys(build.classes ?? {}).length > 0, band = bandToPick(build, bands);
  if (some && band) return { kind: 'pick', title: 'Next class: pick one', note: band, tick: false, band };
  if (some || Object.keys(build.gear ?? {}).length) return { kind: 'done', title: 'Everything planned is done', tick: false };
  const what = [bands.length ? 'class' : '', gear.slots && gear.room ? 'gear' : ''].filter(Boolean);
  return what.length ? { kind: 'start', title: what[0] === 'gear' ? 'Pick their gear' : `Pick a ${what.join(' or ')}`, tick: false } : null;
}

/** Things put together that no card shows: units who aren't in the party, with what they're with, and pairs without a unit at all. */
export interface Outside { units: { unit: Named; with: Named[] }[]; pairs: [Named, Named][] }
export function outside(links: Iterable<Link>, route: Parameters<typeof inRun>[1], o: { roster: string; uses: string[]; party: string[] }): Outside {
  const units = new Map<string, Outside['units'][number]>(), pairs = new Map<string, [Named, Named]>();
  const at = (key: string) => key.slice(0, key.indexOf('.'));
  for (const l of links) {
    if (!inRun(l.run, route) || !o.uses.includes(at(l.a)) || !o.uses.includes(at(l.b))) continue;
    const ends: Named[] = [{ key: l.a, name: l.an }, { key: l.b, name: l.bn }], unit = ends.find((x) => at(x.key) === o.roster), other = ends.find((x) => x !== unit)!;
    if (!unit) { pairs.set(`${l.a}|${l.b}`, [ends[0], ends[1]]); continue; }
    if (o.party.includes(idOf(unit.key))) continue;
    const had = units.get(unit.key);
    if (!had) units.set(unit.key, { unit, with: [other] }); else if (!had.with.some((x) => x.key === other.key)) had.with.push(other);
  }
  return { units: [...units.values()].sort((a, b) => a.unit.name.localeCompare(b.unit.name)), pairs: [...pairs.values()] };
}
