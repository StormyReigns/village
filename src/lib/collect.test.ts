// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Entry } from '../data/pages/types.ts';
import { BOARD_AT, areasOf, chipsOf, closestArea, countField, filterFields, meter, meterLine, metersOf, missing, namesIn, needField, passes, showsBoard } from './collect.ts';

const area = { key: 'Area', label: 'Area', kind: 'tag' as const, group: true, choices: [{ name: 'Kokiri Forest' }, { name: 'Lost Woods' }, { name: 'Zora River' }] };
const kind = {
  key: 'Kind', label: 'Kind', kind: 'tag' as const, count: true, tile: true,
  choices: [
    { name: 'Gold Skulltula', rewards: [{ at: 50, what: 'Piece of Heart' }, { at: 10, what: "Adult's Wallet" }] },
    { name: 'Piece of Heart', every: 4, makes: 'Heart' },
  ],
};
const e = (id: string, a: string, k: string): Entry => ({ id, name: id, sections: [], categories: { Area: a, Kind: k } });
const list: Block = {
  id: 'collectibles', type: 'checklist', title: 'Collectibles', icon: 'Trophy', fields: [area, kind],
  entries: [e('a', 'Zora River', 'Gold Skulltula'), e('b', 'Kokiri Forest', 'Gold Skulltula'), e('c', 'Kokiri Forest', 'Piece of Heart'), e('d', 'Lost Woods', 'Piece of Heart'), e('f', '', 'Gold Skulltula')],
};

test('a board shows for long grouped lists with no deadlines, or when Set up says always; never when it says never', () => {
  assert.equal(showsBoard(list, BOARD_AT, false), false);
  assert.equal(showsBoard(list, BOARD_AT + 1, false), true);
  assert.equal(showsBoard(list, 500, true), false, 'deadlines keep deadline order');
  assert.equal(showsBoard({ ...list, fields: [{ ...area, board: 'always' }, kind] }, 3, false), true);
  assert.equal(showsBoard({ ...list, fields: [{ ...area, board: 'never' }, kind] }, 500, false), false);
  assert.equal(showsBoard({ ...list, fields: [kind] }, 500, false), false, 'not grouped: no board');
  assert.equal(countField(list)?.key, 'Kind');
});

test("tiles follow the group field's list, with entries that have none last", () => {
  const done = new Set(['b', 'c']);
  const areas = areasOf(list.entries, area, (x) => done.has(x.id));
  assert.deepEqual(areas.map((a) => [a.name, a.got, a.items.length, a.done]), [
    ['Kokiri Forest', 2, 2, true], ['Lost Woods', 0, 1, false], ['Zora River', 0, 1, false], ['Somewhere else', 0, 1, false],
  ]);
  // Next up: nothing started but finished areas, so the first area left in the list's order.
  assert.equal(closestArea(areas)?.name, 'Lost Woods');
  assert.equal(closestArea(areasOf(list.entries, area, () => false))?.name, 'Kokiri Forest', 'a fresh save starts at the start');
  assert.equal(closestArea(areasOf(list.entries, area, () => true)), undefined);
  // Started areas win over untouched smaller ones: the fewest left among them.
  const more = [...list.entries, e('g', 'Zora River', 'Piece of Heart'), e('h', 'Zora River', 'Gold Skulltula')];
  assert.equal(closestArea(areasOf(more, area, (x) => x.id === 'g'))?.name, 'Zora River');
});

test('meters: one per kind in list order, rewards as notches with the next spelled out, sets as whole and part', () => {
  const ms = metersOf(list.entries, kind, (x) => x.id === 'a');
  assert.deepEqual(ms.map((m) => [m.name, m.got, m.total]), [['Gold Skulltula', 1, 3], ['Piece of Heart', 0, 2]]);
  const skull = meter('Gold Skulltula', 47, 100, kind.choices[0]);
  assert.deepEqual(skull.rewards.map((r) => [r.at, r.reached, r.place]), [[10, true, 0.1], [50, false, 0.5]]);
  assert.deepEqual(skull.next, { at: 50, what: 'Piece of Heart', more: 3 });
  assert.equal(meterLine(skull), '3 more and you get a Piece of Heart.');
  const hearts = meter('Piece of Heart', 21, 36, kind.choices[1]);
  assert.deepEqual(hearts.set, { every: 4, makes: 'Heart', whole: 5, part: 1 });
  assert.equal(meterLine(hearts), '3 more for the next Heart.');
  assert.equal(meterLine(meter('Piece of Heart', 24, 36, kind.choices[1])), 'A whole new Heart!');
  assert.equal(meterLine(meter('Gold Skulltula', 100, 100, kind.choices[0])), 'All 100 found.');
  assert.equal(meterLine(meter('Big Poe', 3, 10)), '7 left to find.');
  assert.equal(meterLine(meter('Gold Skulltula', 35, 100, { name: 'x', rewards: [{ at: 40, what: '20 Bombchus' }] })), '5 more and you get 20 Bombchus.');
  assert.equal(meterLine(meter('x', 0, 9, { name: 'x', rewards: [{ at: 3, what: 'Echo Gem' }] })), '3 more and you get an Echo Gem.');
});

test('filters: a chip per choice that counts as nothing else; a choice that counts as others shows under each', () => {
  const who = {
    key: 'Who', label: 'Who and when', kind: 'tag' as const, filter: true,
    choices: [{ name: 'Child' }, { name: 'Adult' }, { name: 'Adult, at night', also: ['Adult'] }, { name: 'Either age', also: ['Child', 'Adult'] }],
  };
  assert.deepEqual(chipsOf(who), ['Child', 'Adult']);
  const x = (v: string): Entry => ({ id: v, name: v, sections: [], categories: v ? { Who: v } : {} });
  const asAdult = ['Child', 'Adult', 'Adult, at night', 'Either age', ''].filter((v) => passes(x(v), who, 'Adult'));
  assert.deepEqual(asAdult, ['Adult', 'Adult, at night', 'Either age', ''], 'no value always shows');
  assert.deepEqual(['Child', 'Adult, at night', 'Either age'].filter((v) => passes(x(v), who, 'Child')), ['Child', 'Either age']);
  assert.equal(filterFields({ type: 'checklist', fields: [who, { ...area, filter: true, kind: 'place' }] }).length, 1, 'only tags filter');
});

test('With what I have: what an entry needs that is not marked Got it; names that are not items never count', () => {
  const need = { key: 'You need', label: 'You need', kind: 'links' as const, to: 'items' };
  const rows = [{ name: 'Hookshot', id: 'hookshot' }, { name: 'Bug', id: 'bug' }, { name: 'Longshot', id: 'longshot' }];
  const entry: Entry = { id: 'x', name: 'x', categories: {}, sections: [{ label: 'You need', text: 'Hookshot\nBug: any\nCucco' }] };
  assert.deepEqual(namesIn('Hookshot\nBug: any\n\nCucco'), ['Hookshot', 'Bug', 'Cucco']);
  assert.deepEqual(missing(entry, need, rows, (r) => r.id === 'bug').map((r) => r.name), ['Hookshot']);
  assert.deepEqual(missing(entry, need, rows, () => true), []);
  assert.equal(needField({ type: 'checklist', fields: [need] }, (b) => b === 'items')?.key, 'You need');
  assert.equal(needField({ type: 'checklist', fields: [need] }, () => false), undefined);
});
