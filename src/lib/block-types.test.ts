// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retypeProblem, sheetsProblem, typeName, usedBy } from './block-types.ts';

const empty = { id: 'foes', type: 'collection' as const, title: 'Foes', entries: [] };

test('an empty Block can change its type', () => {
  assert.equal(retypeProblem(empty, []), null);
  assert.equal(typeName('items'), 'an Items');
  assert.equal(typeName('collection'), 'a Collection');
});

test("a Block with entries, a Tier list or Planner, or one they use, keeps its type", () => {
  assert.match(retypeProblem({ ...empty, entries: [{ id: 'x', name: 'Keese', sections: [], categories: {} }] }, []) ?? '', /has entries/);
  assert.match(retypeProblem({ ...empty, type: 'planner' }, []) ?? '', /Planner/);
  assert.match(retypeProblem(empty, [{ id: 'tiers', tierSetup: { ranks: 'foes', tiers: [] } }]) ?? '', /uses Foes/);
  assert.match(retypeProblem(empty, [{ id: 'party', planSetup: { roster: 'units', slots: [{ key: 'w', label: 'Weapon', from: 'foes' }] } }]) ?? '', /uses Foes/);
});

test('a map Block keeps its type', () => {
  assert.match(retypeProblem({ ...empty, look: 'map' }, []) ?? '', /map Block/);
});

test('Sheets go in any game with something to pick from, once', () => {
  const on = (type: 'items' | 'planner' | 'tierlist', title: string) => ({ type, title, page: { title: 'Party' } });
  assert.equal(sheetsProblem([on('items', 'Items')]), null);
  assert.match(sheetsProblem([on('tierlist', 'Tiers')]) ?? '', /add one of those first/);
  const party = { ...on('planner', 'Your party'), planSetup: { roster: 'units' } }, sheets = { ...on('planner', 'Your sheets'), planSetup: { sheets: true } };
  assert.equal(sheetsProblem([on('items', 'Items'), party]), null, 'a party Planner has no sheets of its own');
  assert.match(sheetsProblem([on('items', 'Items'), party, sheets]) ?? '', /in Your sheets, on Party/);
});

test('a Block something works from is named, so it isn’t deleted from under it', () => {
  const tiers = { id: 'tiers', title: 'Unit tiers', tierSetup: { ranks: 'units', tiers: [] } };
  assert.equal(usedBy('units', [{ id: 'units' }, tiers])?.id, 'tiers');
  assert.equal(usedBy('planner', [{ id: 'planner', planSetup: { roster: 'units' } }, tiers]), undefined);
});
