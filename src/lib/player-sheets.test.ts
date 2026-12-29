import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from '@/data/pages/types';
import { addRows, dropOwn, findSource, groupLines, hasRow, linesOf, matchesIn, newKey, nextSort, onlyRows, putOwn, readSheet, sheetBlocks, sheetError, shownColumns, sortLines, toggleChip, toggleRow, toSaved, type Sheet } from './player-sheets.ts';

const card = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const e = (n: number, name: string, categories: Record<string, string>, where: string, more = {}) => ({ id: name.toLowerCase(), name, categories, sections: [{ label: 'Where', text: where }, { label: 'No', text: String(n * 9) }], stats: { hp: n }, ref: { card: card(n) }, ...more });
const pages = [{ id: 'mons', title: 'Pokémon', short: 'Pokémon', icon: 'x', tint: 'leaf', blurb: '', blocks: [
  { id: 'pokemon', type: 'characters', title: 'Pokémon', icon: 'PawPrint', stats: [{ key: 'hp', label: 'HP' }], fields: [
    { key: 'Dex', label: 'Pokédex', kind: 'tag' },
    { key: 'Likes', label: 'Favorites', kind: 'tag', many: true },
    { key: 'Home', label: 'Ideal habitat', kind: 'tag', choices: [{ name: 'Warm' }, { name: 'Bright' }] },
    { key: 'Where', label: 'Where they appear', kind: 'links' },
    { key: 'No', label: 'No.', kind: 'number' }, { key: 'Empty', label: 'Never filled', kind: 'tag' }, { key: 'Late', label: 'Secret', kind: 'tag', spoiler: true }, { key: '@stats', label: 'Stats', kind: 'chart' },
  ], entries: [
    e(1, 'Bulba', { Dex: 'Main', Likes: 'Soft\nCute', Home: 'Bright' }, 'Tall Grass: Common\nBench: Rare'),
    e(2, 'Char', { Dex: 'Main', Likes: 'Fire', Home: 'Warm', Late: 'Yes' }, 'Tall Grass: Rare'),
    e(3, 'Ivy', { Dex: 'Main', Likes: 'Soft', Home: 'Bright' }, 'Field: Rare'),
    e(4, 'Mew', { Dex: 'Main' }, '', { spoiler: true, icon: 'mew.png' }), e(5, 'Abra', { Dex: 'Main', Home: 'Bright' }, 'Tall Grass'),
    { id: 'part', name: 'Part 1', header: true, categories: {}, sections: [] },
  ] },
  { id: 'plan', type: 'planner', title: 'Plan', icon: 'x', entries: [] },
] }] as unknown as Page[];
const src = findSource(pages, 'pokemon', () => 'Leaf')!;
const sheet = (more: Partial<Sheet> = {}): Sheet => ({ title: 'Farm', own: [{ key: 'farm', name: 'Which farm', chips: [{ key: 'e', name: 'East' }, { key: 'w', name: 'West' }] }], rows: [1, 2, 3, 5].map((n) => ({ card: card(n), set: {} })), ...more });
const col = (s: Sheet, key: string) => shownColumns({ ...s, columns: [key] }, src)[0];

test('a Block gives its entries and the fields that have something in them', () => {
  assert.deepEqual(sheetBlocks(pages), [{ block: 'pokemon', title: 'Pokémon', icon: 'PawPrint', tint: 'leaf', count: 5 }]);
  assert.equal(findSource(pages, 'plan', () => undefined), null);
  assert.deepEqual(src.columns.map((c) => c.key), ['field:Dex', 'field:Likes', 'field:Home', 'field:Where', 'field:No', 'field:Late', 'stat:hp']);
  assert.deepEqual(src.rows[0].v, [['Main'], ['Soft', 'Cute'], ['Bright'], ['Tall Grass', 'Bench'], '9', null, '1']);
  assert.equal(src.rows[0].y, 'Leaf'); assert.equal(src.rows[3].i, 'mew.png'); assert.equal(src.rows[3].x, 1);
  assert.equal(onlyRows(src, new Set([card(2)])).rows.length, 1);
});

test("until the player picks, their own columns show, then the ones rows can match on, never a spoiler", () => {
  assert.deepEqual(shownColumns(sheet(), src).map((c) => c.key), ['own:farm', 'field:Dex', 'field:Likes', 'field:Home', 'field:Where']);
  assert.deepEqual(shownColumns(sheet({ columns: ['field:Where', 'field:Gone', 'own:farm'] }), src).map((c) => c.key), ['field:Where', 'own:farm']);
});

test('values two or more rows share match, whatever is written after a habitat', () => {
  const s = sheet(), { lines } = linesOf(s, src);
  const m = matchesIn(lines, col(s, 'field:Where'));
  assert.deepEqual([...m].map(([v, x]) => [v, x.n]), [['Tall Grass', 3]]);
  assert.equal(matchesIn(lines, col(s, 'field:No')).size, 0, 'numbers never match');
  assert.deepEqual([...matchesIn(lines, col(s, 'own:farm')).values()].map((x) => x.n), [0, 0], 'their own chips keep a tint each');
});

test('grouped: under each value, the unsorted first in their own column and last in a Block’s', () => {
  let s = sheet();
  s = toggleChip(toggleChip(s, card(1), 'farm', 'w'), card(1), 'farm', 'e');
  s = toggleChip(s, card(2), 'farm', 'e');
  const lines = linesOf(s, src).lines, names = (key: string) => groupLines(lines, col(s, key))!.map((g) => [g.name, ...g.lines.map((l) => l.e.n)]);
  assert.deepEqual(names('own:farm'), [['Which farm: not set', 'Ivy', 'Abra'], ['East', 'Bulba', 'Char'], ['West', 'Bulba']]);
  assert.deepEqual(names('field:Home'), [['Warm', 'Char'], ['Bright', 'Bulba', 'Ivy', 'Abra']], "the builders' order");
  assert.deepEqual(names('field:Likes'), [['Soft', 'Bulba', 'Ivy'], ['Cute', 'Bulba'], ['Fire', 'Char'], ['Favorites: none', 'Abra']], 'the biggest first');
  assert.equal(groupLines(lines, undefined), null);
});

test('sorted by any column, with nothing there last both ways', () => {
  const s = sheet(), { lines } = linesOf(s, src), by = (by: string, down = false) => sortLines(lines, { by, down }, shownColumns({ ...s, columns: [by] }, src)).map((l) => l.e.n);
  assert.deepEqual(by('name'), ['Abra', 'Bulba', 'Char', 'Ivy']);
  assert.deepEqual(by('field:No', true), ['Abra', 'Ivy', 'Char', 'Bulba']);
  assert.deepEqual(by('field:Likes'), ['Char', 'Bulba', 'Ivy', 'Abra']);
  assert.equal(by('field:Likes', true).at(-1), 'Abra');
  assert.deepEqual(sortLines(lines, undefined, []), lines);
  assert.deepEqual([nextSort(undefined, 'a'), nextSort({ by: 'a', down: false }, 'a'), nextSort({ by: 'a', down: true }, 'a')], [{ by: 'a', down: false }, { by: 'a', down: true }, undefined]);
});

test('changing one: rows, chips and columns', () => {
  const s = sheet();
  assert.equal(hasRow(toggleRow(s, card(4)), card(4)), true);
  assert.equal(toggleRow(s, card(1)).rows.length, 3);
  assert.equal(addRows(s, [card(1), card(4)]).rows.length, 5);
  const t = toggleChip(s, card(1), 'farm', 'e');
  assert.equal(t.rows[1], s.rows[1], 'only the row changed is new');
  assert.deepEqual(toggleChip(t, card(1), 'farm', 'e').rows[0].set, { farm: [] });
  const two = putOwn({ ...t, columns: ['field:Home', 'own:farm', 'field:Dex'], group: 'own:farm', sort: { by: 'own:farm', down: true } }, { key: 'why', name: 'Purpose', chips: [] });
  assert.deepEqual(two.columns, ['field:Home', 'own:farm', 'own:why', 'field:Dex']);
  const gone = dropOwn(two, 'farm');
  assert.deepEqual([gone.columns, gone.group, gone.sort, gone.rows[0].set, gone.own.length], [['field:Home', 'own:why', 'field:Dex'], undefined, undefined, {}, 1]);
  const key = newKey([{ key: 'x' }]); assert.match(key, /^[a-z0-9]{1,12}$/);
});

test('saved and read back the same, and a stranger’s shape never breaks it', () => {
  const s = toggleChip(sheet({ columns: ['field:Home'], group: 'field:Home', sort: { by: 'name', down: true } }), card(1), 'farm', 'e');
  assert.deepEqual(readSheet(s.title, JSON.parse(JSON.stringify(toSaved(s)))), s);
  assert.deepEqual(readSheet(null, null), { title: 'My sheet', rows: [], own: [] });
  assert.deepEqual(readSheet('A', { rows: [null, { card: 3 }, { card: 'x', set: { a: 'b' } }], own: [{ key: 1 }], sort: 4 }), { title: 'A', rows: [{ card: 'x', set: { a: [] } }], own: [] });
  assert.equal(linesOf(sheet({ rows: [{ card: card(1), set: {} }, { card: card(9), set: {} }] }), src).gone, 1);
  assert.match(sheetError('TypeError: Failed to fetch'), /kept on this device/); assert.equal(sheetError('That sheet isn’t yours.'), 'That sheet isn’t yours.'); assert.match(sheetError('syntax error at'), /Try again/);
});
