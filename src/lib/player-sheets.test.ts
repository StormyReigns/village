import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from '@/data/pages/types';
import { addRows, allColumns, bestIn, cellValues, cleanNumber, compares, copyOf, dropOwn, missingIn, setNumber, sheetHref, sheetsHome, totalsOf, exampleRows, sheetStarts, startWords, findSource, groupLines, hasRow, linesOf, matchesIn, newKey, nextSort, onlyRows, putOwn, readSheet, sheetBlocks, sheetError, shownColumns, sortLines, toggleChip, toggleRow, toSaved, type Sheet } from './player-sheets.ts';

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
  assert.deepEqual(sheetBlocks(pages), [{ block: 'pokemon', title: 'Pokémon', icon: 'PawPrint', type: 'characters', tint: 'leaf', count: 5, leads: 'values' }]);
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

// A tactics game's units: a faction, a gift only some have, and a row of stats. What's compared there is the figures.
const unit = (n: number, name: string, group: string, stats: Record<string, number> | undefined, more: Record<string, string> = {}) => ({ id: name.toLowerCase(), name, categories: { Group: group, ...more }, sections: [], stats, ref: { card: card(n) } });
const army = [{ id: 'army', title: 'Units', short: 'Units', icon: 'x', tint: 'berry', blurb: '', blocks: [
  { id: 'units', type: 'characters', title: 'Units', icon: 'Users', stats: ['hp', 'str', 'mag', 'spd'].map((key) => ({ key, label: key.toUpperCase() })), fields: [
    { key: 'Group', label: 'Group', kind: 'tag' }, { key: 'Gift', label: 'Likes', kind: 'tag' }, { key: '@stats', label: 'Stats', kind: 'chart' },
  ], entries: [
    unit(1, 'Ada', 'North', { hp: 30, str: 35, mag: 5, spd: 55 }), unit(2, 'Bo', 'North', undefined), unit(3, 'Cy', 'South', { hp: 50, str: 35, mag: 5, spd: 35 }),
    unit(4, 'Di', 'South', { hp: 45, str: 45, mag: 5, spd: 45 }), unit(5, 'Ed', 'East', { hp: 30, str: 30, mag: 5, spd: 40 }, { Gift: 'Tea' }),
  ] },
  { id: 'story', type: 'timeline', title: 'Story', icon: 'Flag', fields: [{ key: 'What', label: 'What happens', kind: 'longtext' }], entries: [{ id: 'one', name: 'Chapter 1', categories: {}, sections: [{ label: 'What', text: 'It begins.' }], ref: { card: card(9) } }] },
] }] as unknown as Page[];
const units = findSource(army, 'units', () => undefined)!;
const picked = (...n: number[]): Sheet => ({ title: '', own: [], rows: n.map((x) => ({ card: card(x), set: {} })) });

test('a Block of figures opens on its figures, and a column none of the rows has anything in is left out', () => {
  assert.equal(units.leads, 'numbers'); assert.equal(src.leads, 'values');
  assert.deepEqual(units.columns.filter((c) => c.first).map((c) => c.key), ['field:Group', 'stat:hp', 'stat:str', 'stat:mag', 'stat:spd']);
  // Nobody picked has a gift, so "Likes" would be a column of dashes: the player can still show it.
  assert.deepEqual(shownColumns(picked(1, 3), units).map((c) => c.key), ['field:Group', 'stat:hp', 'stat:str', 'stat:mag', 'stat:spd']);
  // Bo has no figures yet: the columns stay, since others do. Alone, with nothing to show, the site's pick stands.
  assert.equal(shownColumns(picked(2), units).length, 1);
  assert.equal(shownColumns(picked(), units).length, 5);
  // What the player chose is never second-guessed.
  assert.deepEqual(shownColumns({ ...picked(1), columns: ['field:Gift'] }, units).map((c) => c.key), ['field:Gift']);
});

test('the highest figure in a stat is marked where rows differ, and never a number that is not a stat', () => {
  const s = picked(1, 2, 3, 4), { lines } = linesOf(s, units), by = (key: string) => shownColumns({ ...s, columns: [key] }, units)[0];
  assert.equal(bestIn(lines, by('stat:spd')), 55);
  assert.equal(bestIn(lines, by('stat:mag')), null, 'all the same');
  assert.equal(bestIn(lines.slice(0, 2), by('stat:hp')), null, 'only one has a figure');
  assert.equal(bestIn(linesOf(sheet(), src).lines, col(sheet(), 'field:No')), null);
});

test('what a sheet can be made of: only what has something to compare, named by what it is for', () => {
  const starts = sheetStarts(sheetBlocks(army));
  assert.deepEqual(starts.map((b) => [b.block, b.leads]), [['units', 'numbers']]);
  // Who's in the game comes before a longer list of things.
  const things = { ...starts[0], block: 'items', type: 'items' as const, count: 900, leads: 'values' as const };
  assert.deepEqual(sheetStarts([things, starts[0]]).map((b) => b.block), ['units', 'items']);
  assert.equal(startWords(starts[0]), 'Compare Units');
  assert.equal(startWords(sheetBlocks(pages)[0]), 'Pokémon that go together');
  // Where nothing compares, everything is offered rather than nothing.
  const plain = sheetBlocks(army).filter((b) => !b.leads);
  assert.deepEqual(sheetStarts(plain).map((b) => startWords(b)), ['Story sheet']);
});

test("the example is the Block's own: figures that are filled in, or a few that share something and one that doesn't", () => {
  assert.deepEqual(exampleRows(units), [card(1), card(3), card(4)]);
  const shown = exampleRows(src);
  assert.ok(!shown.includes(card(4)), 'never a spoiler');
  const likes = (c: string) => src.rows.find((r) => r.c === c)!.v[1];
  assert.deepEqual(shown.slice(0, 2).map(likes), [['Soft', 'Cute'], ['Soft']]);
  assert.equal(shown.length, 3);
});

test('what none of the rows has: only where there is a handful to have, and some but not all are there', () => {
  const s = picked(1, 3), { lines } = linesOf(s, units);
  const gaps = missingIn(lines, shownColumns(s, units), units);
  assert.deepEqual(gaps.map((g) => [g.column.label, g.values]), [['Group', ['East']]]);
  assert.deepEqual(missingIn(linesOf(picked(1), units).lines, shownColumns(picked(1), units), units), [], 'one row is not a team');
  assert.deepEqual(missingIn(linesOf(picked(1, 3, 5), units).lines, shownColumns(picked(1, 3, 5), units), units), [], 'nothing is missing');
  // A spoiler entry's values are never given away as "missing".
  const farm = sheet(), all = missingIn(linesOf(farm, src).lines, allColumns(farm, src), src);
  assert.ok(all.every((g) => !g.column.spoiler && !g.column.own));
});

test('a number column of the player own: one number a row, added up; stats are never added up', () => {
  assert.equal(cleanNumber(' 12 '), '12'); assert.equal(cleanNumber('2,5'), '2.5'); assert.equal(cleanNumber('-3'), '-3'); assert.equal(cleanNumber('007'), '7');
  for (const bad of ['', 'lots', '1e9', '1234567890', '1.2345', '--1']) assert.equal(cleanNumber(bad), null, bad);
  let s: Sheet = readSheet('Shop', { own: [{ key: 'qty', name: 'How many', kind: 'number', chips: [{ key: 'x', name: 'no' }] }], rows: [1, 3, 4].map((n) => ({ card: card(n) })) });
  assert.deepEqual(s.own, [{ key: 'qty', name: 'How many', chips: [], kind: 'number' }]);
  s = setNumber(setNumber(setNumber(s, card(1), 'qty', '2'), card(3), 'qty', '1.5'), card(4), 'qty', '4');
  s = setNumber(s, card(4), 'qty', null);
  assert.deepEqual(toSaved(s).rows, [{ card: card(1), set: { qty: ['2'] } }, { card: card(3), set: { qty: ['1.5'] } }, { card: card(4) }]);
  const { lines } = linesOf(s, units), cols = allColumns(s, units), qty = cols[0];
  assert.equal(qty.kind, 'number'); assert.deepEqual(cellValues(lines[0], qty), ['2']);
  assert.deepEqual(totalsOf(lines, cols), [{ key: 'own:qty', label: 'How many', sum: 3.5 }]);
  assert.deepEqual(sortLines(lines, { by: 'own:qty', down: true }, cols).map((l) => l.e.n), ['Ada', 'Cy', 'Di']);
  assert.equal(matchesIn(lines, qty).size, 0);
  // A Block's own number field adds up too.
  const farm = sheet(), nos = totalsOf(linesOf(farm, src).lines, allColumns(farm, src));
  assert.deepEqual(nos.map((t) => t.key), ['field:No']);
});

test('ways in: where the sheets are, what compares, and a copy of a shared sheet', () => {
  const withSheets = [...army, { id: 'plans', title: 'Plans', short: 'Plans', icon: 'x', tint: 'slate', blurb: '', blocks: [{ id: 'mine', type: 'planner', title: 'Your sheets', icon: 'x', entries: [], planSetup: { sheets: true } }] }] as unknown as Page[];
  assert.deepEqual(sheetsHome(withSheets), { page: 'plans', block: 'mine' }); assert.equal(sheetsHome(army), null);
  assert.equal(sheetHref('g', { page: 'plans', block: 'mine' }, 'abc'), '/g/g/plans?sheet=abc#mine');
  assert.deepEqual(army[0].blocks.map((b) => compares(b)), [true, false]);
  const theirs: Sheet = { ...sheet({ group: 'own:farm' }), title: 'x'.repeat(60) }, mine = copyOf(theirs);
  assert.equal(mine.title.length, 60); assert.equal(mine.group, 'own:farm'); assert.deepEqual(mine.own, theirs.own);
  assert.notEqual(mine.rows[0], theirs.rows[0]); assert.deepEqual(mine.rows, theirs.rows);
});
