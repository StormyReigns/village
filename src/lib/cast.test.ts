import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Entry } from '../data/pages/index.ts';
import { eitherFilter, GRID_PAST, isEither, isLong, opensAsList, PROFILES_MAX } from './cast.ts';

const entry = (i: number, met: string): Entry => ({ id: `e${i}`, name: `E${i}`, sections: met ? [{ label: 'Age', text: met }] : [], categories: {} });
const cast = (...met: string[]) => met.map((m, i) => entry(i, m));
const block = (more = {}): Pick<Block, 'fields' | 'type'> => ({ type: 'characters', fields: [{ key: 'Age', label: 'Met as', kind: 'text', ...more }] });

test('someone met as both is found under each', () => {
  const people = cast('Adult', 'Child', 'Child and adult', 'Adult', 'Child');
  const f = eitherFilter(block(), people)!;
  assert.deepEqual(f.values, ['Child', 'Adult']);
  const met = (v: string) => people.filter((e) => isEither(e, f, v)).map((e) => e.id);
  assert.deepEqual(met('Child'), ['e1', 'e2', 'e4']);
  assert.deepEqual(met('Adult'), ['e0', 'e2', 'e3']);
});

test('ages, names, spoilers and half-filled fields are no filter', () => {
  assert.equal(eitherFilter(block(), cast('17', '18', '17 and 18', '17', '18')), null);
  assert.equal(eitherFilter(block(), cast('Ann Lee', 'Bo Ray', 'Cy Fox and Di Orr', 'Ed Poe', 'Flo Ash')), null);
  assert.equal(eitherFilter(block({ spoiler: true }), cast('Adult', 'Child', 'Child and adult', 'Adult', 'Child')), null);
  assert.equal(eitherFilter(block(), cast('Child and adult', 'Child', 'Adult', 'Child', 'Adult', '', '', '')), null);
  assert.equal(eitherFilter(block(), []), null);
});

test('a big cast opens as a list, a small one as profiles', () => {
  const many = Array.from({ length: PROFILES_MAX + 1 }, (_, i) => entry(i, ''));
  assert.equal(opensAsList({ entries: many }), true);
  assert.equal(opensAsList({ entries: many.slice(1) }), false);
  assert.equal(opensAsList({ entries: [{ ...many[0], header: true }, ...many.slice(1)] }), false);
});

test('past a number of entries it opens as pictures, counted with spoilers hidden', () => {
  const many = Array.from({ length: GRID_PAST + 1 }, (_, i) => entry(i, ''));
  assert.equal(isLong({ entries: many }), true);
  assert.equal(isLong({ entries: many.slice(1) }), false);
  assert.equal(isLong({ entries: [{ ...many[0], spoiler: true }, ...many.slice(1)] }), false);
});
