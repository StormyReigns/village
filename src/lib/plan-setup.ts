import type { Block } from '../data/pages/types.ts';
import { slotKeyFor, type PlanSetup, type PlanSlot } from './planner.ts';

// Set up for a Planner (docs/blocks/planner.md, "Set up"; Build 78b): one list, "What players plan with", a tick for each Block of the
// game a Planner can pick from. Plain and tested (plan-setup.test.ts).

/** The kinds of Block a Planner picks from, in the list's order. */
export const PLANS_WITH: Block['type'][] = ['characters', 'classes', 'items'];
type Pickable = Pick<Block, 'id' | 'type' | 'title'>;

export const isTicked = (setup: PlanSetup, b: Pickable) =>
  (b.type === 'characters' ? setup.roster === b.id : b.type === 'classes' ? setup.classes === b.id : (setup.slots ?? []).some((s) => s.from === b.id));

/** What unticking took away, by Block, so ticking it again on the same visit brings it back as it was. */
export type Unticked = Record<string, { unlock?: string[]; slots?: PlanSlot[] }>;

/**
 * Ticks a Block or unticks it. A party is made of one Characters Block and takes one Classes Block, so ticking another takes the first
 * one's place. Items come in with one slot named after their Block. Slot keys never change: players' plans are kept by them.
 */
export function tick(setup: PlanSetup, b: Pickable, on: boolean, was: Unticked): { setup: PlanSetup; was: Unticked } {
  if (on === isTicked(setup, b)) return { setup, was };
  if (b.type === 'characters') {
    const next = { ...was, ...(setup.roster ? { [setup.roster]: { unlock: setup.unlock } } : {}) };
    return { setup: { ...setup, roster: on ? b.id : '', unlock: on ? was[b.id]?.unlock : undefined }, was: next };
  }
  if (b.type === 'classes') return { setup: { ...setup, classes: on ? b.id : undefined }, was };
  const slots = setup.slots ?? [];
  if (!on) return { setup: { ...setup, slots: slots.filter((s) => s.from !== b.id) }, was: { ...was, [b.id]: { slots: slots.filter((s) => s.from === b.id) } } };
  return { setup: { ...setup, slots: [...slots, ...(was[b.id]?.slots?.length ? was[b.id].slots! : [newSlot(b.title, b.id, slots, was)])] }, was };
}

/** A slot from its name, its key unlike any there is or was. */
export const newSlot = (label: string, from: string, slots: PlanSlot[], was: Unticked): PlanSlot =>
  ({ key: slotKeyFor(label, [...slots, ...Object.values(was).flatMap((w) => w.slots ?? [])].map((s) => s.key)), label: label.slice(0, 40), from, count: 1 });

/** What this setup names that the game no longer has. It's shown, so it can be taken out, and it stays until someone does. */
export function missing(setup: PlanSetup, blocks: Pickable[]): { roster?: string; classes?: string; slots: PlanSlot[] } {
  const has = (id: string | undefined, type: Block['type']) => !id || blocks.some((b) => b.id === id && b.type === type);
  return { ...(has(setup.roster, 'characters') ? {} : { roster: setup.roster }), ...(has(setup.classes, 'classes') ? {} : { classes: setup.classes }), slots: (setup.slots ?? []).filter((s) => !has(s.from, 'items')) };
}
