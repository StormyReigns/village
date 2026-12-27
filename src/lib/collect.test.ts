// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Entry, Route } from '../data/pages/types.ts';
import { BOARD_AT, areasOf, byNumber, chipsOf, closestArea, countField, filterFields, leftFor, leftLink, leftStarted, leftText, listOrder, meter, meterLine, metersOf, missing, namesIn, needField, orderField, passes, showsBoard, tickWord } from './collect.ts';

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

test("the board's word for a tick is found unless Set up gives another", () => {
  assert.equal(tickWord(list), 'found');
  assert.equal(tickWord({ ...list, fields: [{ ...area, ticked: ' Built ' }, kind] }), 'built');
  assert.equal(meterLine(meter('Trap', 1, 3)), '2 left to find.');
  assert.equal(meterLine(meter('Trap', 1, 3), 'built'), '2 left.');
  assert.equal(meterLine(meter('Trap', 3, 3), 'built'), 'All 3 built.');
});

test("who's left: counted from the ticks where they live, by route, and only once any is ticked", () => {
  const row = (id: string, routes?: Route[]) => ({ name: id, id, href: '/' + id, note: '', ...(routes ? { routes } : {}) });
  const inc = { key: 'cast.Spots', label: 'Who comes', where: 'Cast', tint: 'sky' as const, tick: 'recruited:cast.', byName: { 'tall grass': [row('ember'), row('gale'), row('moss', ['cai'])] } };
  const from = { key: '@from:cast.Spots', label: 'Who comes', kind: 'links' as const };
  assert.equal(leftLink({ fields: [from] }, [inc]), undefined, 'not switched on in Set up');
  assert.equal(leftLink({ fields: [{ ...from, left: 'to meet', off: true }] }, [inc]), undefined, 'the row is off');
  assert.equal(leftLink({ fields: [{ ...from, left: 'to meet' }] }, [{ ...inc, tick: undefined }]), undefined, 'nothing there can be ticked');
  const l = leftLink({ fields: [{ ...from, left: 'to meet' }] }, [inc])!;
  assert.equal(l.chip, 'Still some to meet');
  const none = new Set(['spots.a', 'got:cast.ember']);
  assert.equal(leftStarted(l, none), false, 'other ticks are not these');
  assert.equal(leftText(l, leftFor('Tall Grass', l, none), false), 'Who comes: 3');
  const some = new Set(['recruited:cast.ember']);
  assert.deepEqual(leftFor(' tall grass', l, some), { total: 3, left: 2 });
  assert.equal(leftText(l, leftFor('Tall Grass', l, some), leftStarted(l, some)), '2 of 3 to meet');
  assert.deepEqual(leftFor('Tall Grass', l, some, 'leda'), { total: 2, left: 1 }, "another route's stay out");
  assert.equal(leftText(l, { total: 3, left: 0 }, true), 'None left to meet');
  assert.equal(leftText(l, leftFor('Dock', l, some), true), '', 'nothing links here');
});

test("an opened entry's arrows go as the list does: group by group, by number inside each", () => {
  const no = { key: 'No.', label: 'No.', kind: 'number' as const, tile: true };
  const at = (id: string, a: string, n: string): Entry => ({ id, name: id, categories: a ? { Area: a } : {}, sections: [{ label: 'No.', text: n }] });
  const xs = [at('lost-1', 'Lost Woods', '1'), at('kokiri-10', 'Kokiri Forest', '10'), at('loose-1', '', '1'), at('kokiri-2', 'Kokiri Forest', '2')];
  const block = { type: 'checklist' as const, fields: [area, no] };
  assert.equal(listOrder(xs, block, false).map((x) => x.id).join(' '), 'kokiri-2 kokiri-10 lost-1 loose-1');
  assert.equal(listOrder(xs, block, true), xs, 'deadlines keep their order');
  assert.equal(listOrder(list.entries, list, false), list.entries, 'no number on the rows: left alone');
});

test('a grouped list goes by the number on its rows: 2 before 10, none last, ties as they were', () => {
  const no = { key: 'No.', label: 'No.', kind: 'number' as const, tile: true };
  const at = (id: string, n?: string): Entry => ({ id, name: id, categories: {}, sections: n ? [{ label: 'No.', text: n }] : [] });
  const order = (xs: Entry[], f = orderField({ type: 'checklist', fields: [area, no] })) => byNumber(xs, f).map((x) => x.id).join(' ');
  assert.equal(order([at('ten', '10'), at('none'), at('two', '2'), at('big', '1,200'), at('also-two', '2')]), 'two also-two ten big none');
  assert.equal(orderField({ type: 'checklist', fields: [{ ...area, group: undefined }, no] }), undefined, 'not grouped');
  assert.equal(orderField({ type: 'checklist', fields: [area, { ...no, tile: undefined }] }), undefined, 'not on the rows');
  assert.equal(orderField(list), undefined);
  assert.equal(byNumber(list.entries, undefined), list.entries, 'a list with no number is left alone');
});
