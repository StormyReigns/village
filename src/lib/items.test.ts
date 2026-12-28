// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { differs, groupOrder, heatAmong, isMeasure, ownWords, parseSpan, saidByAll } from './items.ts';
import { ITEM_FIELDS, amountText, canTile, fieldsOf, johnDoe, tileFields, withCommon, MADE_FROM } from './fields.ts';
import { linkedFrom } from './entry-links.ts';
import type { EntryContent } from '../data/pages/types.ts';

test('letter ranks group best first (a range by its best letter), with "No rank" and the like after them', () => {
  assert.deepEqual(groupOrder(['C', 'E', 'D–C', 'C–B', 'No rank', 'B–A', 'B', 'S', 'A', 'Unlisted']),
    ['S', 'A', 'B–A', 'B', 'C–B', 'C', 'D–C', 'E', 'No rank', 'Unlisted']);
});

test('other tags keep the order they first appear in', () => {
  assert.deepEqual(groupOrder(['Key item', 'Material', 'Quest item']), ['Key item', 'Material', 'Quest item']);
});

test('an Items Block with no setup starts from the item fields', () => {
  assert.equal(fieldsOf({ type: 'items' }), ITEM_FIELDS);
  assert.deepEqual(withCommon([], 'items').map((f) => f.key), ITEM_FIELDS.map((f) => f.key));
});

test('a tile holds at most three things, and never long text or lists', () => {
  const fields = ITEM_FIELDS.map((f) => ({ ...f, off: false, tile: true }));
  const on = tileFields({ type: 'items', fields });
  assert.equal(on.length, 3);
  assert.ok(on.every(canTile));
  assert.ok(!canTile({ key: 'What it does', label: 'What it does', kind: 'longtext' }));
});

const item = (name: string, madeFrom?: string): EntryContent => ({ name, categories: {}, sections: madeFrom ? [{ label: MADE_FROM, text: madeFrom }] : [] });

test('"Used to make" is worked out from other items\' "Made from"', () => {
  const all = [item('Iron Sword', 'Iron Ore: 3\nOak Log: 1'), item('Iron Shield', 'iron ore: 2'), item('Iron Ore'), item('Oak Log')];
  assert.deepEqual(linkedFrom('Iron Ore', all, MADE_FROM), [{ name: 'Iron Sword', note: '3' }, { name: 'Iron Shield', note: '2' }]);
  assert.deepEqual(linkedFrom('Oak Log', all, MADE_FROM), [{ name: 'Iron Sword', note: '1' }]);
  assert.deepEqual(linkedFrom('Iron Sword', all, MADE_FROM), []);
});

test('a number on a link is how many', () => {
  assert.equal(amountText('3'), '× 3');
  assert.equal(amountText('from the smith'), 'from the smith');
});

test('the Items sample is an item, not John Doe', () => {
  const sample = johnDoe({ type: 'items', fields: ITEM_FIELDS, stats: [] });
  assert.equal(sample.name, 'Sample item');
  assert.equal(sample.categories.Type, 'Material');
  assert.ok(sample.sections.some((s) => s.label === MADE_FROM));
});

test('row columns: the stats a section has, in order, starred ones first in line for a phone', async () => {
  const { rowColumns } = await import('./items.ts');
  const d = (key: string, headline?: boolean) => ({ key, label: key, better: 'high' as const, ...(headline ? { headline } : {}) });
  const defs = [d('might'), d('hit'), d('weight'), d('crit'), d('uses'), d('range'), d('worth')];
  // Swords have no uses: no Uses column.
  const swords = [{ stats: { might: 5, hit: 90, weight: 4, crit: 0 } }];
  assert.deepEqual(rowColumns(defs, swords).map((c) => [c.def.key, c.room]), [['might', 0], ['hit', 0], ['weight', 0], ['crit', 0]]);
  const all = [{ stats: { might: 1, hit: 1, weight: 1, crit: 1, uses: 1, range: 1, worth: 1 } }];
  assert.deepEqual(rowColumns(defs, all).map((c) => c.room), [0, 0, 0, 0, 1, 1, 2]);
  // A star moves Worth into the phone's four; display order stays Set up's.
  const starred = [...defs.slice(0, 6), d('worth', true)];
  assert.deepEqual(rowColumns(starred, all).map((c) => [c.def.key, c.room]), [['might', 0], ['hit', 0], ['weight', 0], ['crit', 1], ['uses', 1], ['range', 2], ['worth', 0]]);
});

test('a category is detailed when any item has a number, unless a builder pinned it', async () => {
  const { categoryView } = await import('./items.ts');
  const defs = [{ key: 'might', label: 'Might', better: 'high' as const }];
  assert.equal(categoryView([{}, { stats: { might: 3 } }], defs), 'detailed');
  assert.equal(categoryView([{}, { stats: { other: 3 } }], defs), 'simple');
  assert.equal(categoryView([{ stats: { might: 3 } }], defs, 'simple'), 'simple');
});

test('compare marks the clear best only', async () => {
  const { bestValue } = await import('./items.ts');
  assert.equal(bestValue([9, 11, undefined], 'high'), 11);
  assert.equal(bestValue([4, 6], 'low'), 4);
  assert.equal(bestValue([90, 90], 'high'), undefined);
  assert.equal(bestValue([5], 'high'), undefined);
});

test('sections under five items fold into one Other at the end', async () => {
  const { foldSmall } = await import('./items.ts');
  const g = (name: string, n: number) => ({ name, items: Array.from({ length: n }, (_, i) => `${name}${i}`) });
  const out = foldSmall([g('Quest item', 1), g('Equipment', 26), g('License', 1), g('Gift', 108), g('Spell scroll', 2), g('Other', 3)]);
  assert.deepEqual(out.map((x) => x.name), ['Equipment', 'Gift', 'Other']);
  assert.deepEqual(out[2].holds, ['Quest item', 'License', 'Spell scroll']);
  assert.deepEqual(out[2].items, ['Quest item0', 'License0', 'Spell scroll0', 'Spell scroll1', 'Other0', 'Other1', 'Other2']);
});

test('a lone small section, or a shelf of only small ones, stays as it is', async () => {
  const { foldSmall } = await import('./items.ts');
  const g = (name: string, n: number) => ({ name, items: Array.from({ length: n }, () => name) });
  assert.deepEqual(foldSmall([g('Sword', 24), g('Gauntlet', 4)]).map((x) => x.name), ['Sword', 'Gauntlet']);
  assert.deepEqual(foldSmall([g('A', 2), g('B', 3)]).map((x) => x.name), ['A', 'B']);
});

test('a builder\'s own choices keep their sections however small; the rest still fold', async () => {
  const { foldSmall } = await import('./items.ts');
  const g = (name: string, n: number) => ({ name, items: Array.from({ length: n }, () => name) });
  const names = (groups: ReturnType<typeof g>[], listed?: string[]) => foldSmall(groups, listed).map((x) => x.name);
  const kits = [g('Homes', 16), g('Power', 4), g('Legendary', 3)];
  assert.deepEqual(names(kits), ['Homes', 'Other']);
  assert.deepEqual(names(kits, ['Homes', 'Power', 'Legendary']), ['Homes', 'Power', 'Legendary']);
  assert.deepEqual(names([...kits, g('Stray', 1), g('Odd', 2)], ['Homes', 'Power', 'Legendary']), ['Homes', 'Power', 'Legendary', 'Other']);
  // Ones with no type stay in Other, last, even when a builder listed an "Other".
  assert.deepEqual(names([g('Homes', 16), g('Power', 4), g('Stray', 1), g('Other', 6)], ['Homes', 'Power', 'Other']), ['Homes', 'Power', 'Other']);
});

test('Compare reads a reach like Range as a span, and only number-like text as a measure', () => {
  assert.deepEqual(parseSpan('1–2'), [1, 2]);
  assert.deepEqual(parseSpan('3-10'), [3, 10]);
  assert.deepEqual(parseSpan('2'), [2, 2]);
  assert.equal(parseSpan('Long'), null);
  assert.equal(isMeasure(['1', '1–2', undefined]), true);
  assert.equal(isMeasure(['1', 'far']), false);
  assert.equal(isMeasure([undefined, '']), false);
});

test('Compare heat runs best to worst among the items picked; all the same is no heat', () => {
  assert.deepEqual(heatAmong([2, 12, 18], 'high'), [0, 0.625, 1]);
  assert.deepEqual(heatAmong([2, 8, undefined], 'low'), [1, 0, null]);
  assert.deepEqual(heatAmong([0, 0], 'high'), [null, null]);
});

test('"Differences only" hides a row only when every item matches', () => {
  assert.equal(differs([0, 0, 0]), false);
  assert.equal(differs(['1', '1–2']), true);
  assert.equal(differs([undefined, '']), false);
  assert.equal(differs([undefined, 'Avoid +10.']), true);
});

test('what every item in a section says is found by the sentence, and each keeps its own words', () => {
  const steaks = ['Breaks rocks faster.', 'A bigger boost. Breaks rocks faster.', 'Breaks rocks faster. Needs the expansion.'];
  assert.deepEqual(saidByAll(steaks), ['Breaks rocks faster.']);
  assert.deepEqual(steaks.map((l) => ownWords(l, ['Breaks rocks faster.'])), ['', 'A bigger boost.', 'Needs the expansion.']);
  assert.deepEqual(saidByAll(['Heals 20 HP.', 'Heals 20 HP.', 'Heals 50 HP.']), [], 'one that differs: nothing is said for all');
  assert.deepEqual(saidByAll(['Heals 20 HP.', undefined]), []);
  assert.deepEqual(saidByAll(['Heals 20 HP.']), [], 'one item repeats nothing');
  assert.equal(ownWords('Heals 20 HP. Cheap.', []), 'Heals 20 HP. Cheap.');
});
