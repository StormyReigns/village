// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTicked, missing, newSlot, tick } from './plan-setup.ts';
import type { PlanSetup } from './planner.ts';

const units = { id: 'units', type: 'characters' as const, title: 'Units' }, cast = { id: 'cast', type: 'characters' as const, title: 'Cast' };
const classes = { id: 'classes', type: 'classes' as const, title: 'Classes' }, arms = { id: 'arms', type: 'items' as const, title: 'Weapons and magic' };
const rings = { id: 'rings', type: 'items' as const, title: 'Rings' };
// As Fortune's Weave has it today.
const today: PlanSetup = { roster: 'units', size: 15, unlock: ['Recruit', '@description'], classes: 'classes', slots: [{ key: 'weapons', label: 'Weapons and magic', from: 'arms', count: 3 }] };

test("today's Planner opens ticked as it is", () => {
  assert.deepEqual([units, cast, classes, arms, rings].map((b) => isTicked(today, b)), [true, false, true, true, false]);
  assert.equal(tick(today, arms, true, {}).setup, today, 'ticked already: nothing changes');
});

test('unticked and ticked again on the same visit, everything is as it was', () => {
  for (const b of [units, classes, arms]) {
    const off = tick(today, b, false, {});
    assert.equal(isTicked(off.setup, b), false);
    assert.deepEqual(tick(off.setup, b, true, off.was).setup, today, b.title);
  }
});

test('ticking another Characters Block takes the first one’s place; going back brings its fields back', () => {
  const other = tick(today, cast, true, {});
  assert.deepEqual([other.setup.roster, other.setup.unlock], ['cast', undefined]);
  assert.deepEqual(tick(other.setup, units, true, other.was).setup, today);
});

test('an Items Block comes in with one slot of its own name, and a new slot never takes an old key', () => {
  const on = tick(today, rings, true, {});
  assert.deepEqual(on.setup.slots?.[1], { key: 'rings', label: 'Rings', from: 'rings', count: 1 });
  const off = tick(on.setup, rings, false, on.was);
  assert.equal(newSlot('Rings', 'arms', off.setup.slots!, off.was).key, 'rings-2');
});

test('what the game no longer has is named, not lost', () => {
  assert.deepEqual(missing(today, [units, classes, arms]), { slots: [] });
  assert.deepEqual(missing(today, [units]), { classes: 'classes', slots: today.slots });
});
