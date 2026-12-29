// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from '../data/pages/types.ts';
import { freeSpot, mapError, picksFor, readMap, shelvesOf, thingsByKey, toSaved } from './my-map.ts';

const card = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const entry = (n: number, name: string, more = {}) => ({ id: name.toLowerCase().replace(/ /g, '-'), name, sections: [], categories: {}, ref: { card: card(n), revision: n }, ...more });
const pages = [
  { id: 'cast', title: 'Cast', short: 'Cast', icon: 'Users', tint: 'sky', blurb: '', blocks: [
    { id: 'cast', type: 'characters', title: 'Friends', icon: 'Users', filters: ['Job'], symbols: { Burn: 'Flame' }, entries: [entry(1, 'Ember', { categories: { Job: 'Burn' }, icon: 'x.webp' }), entry(2, 'Gale'), entry(3, 'The Traitor', { spoiler: true })] },
    { id: 'tiers', type: 'tierlist', title: 'Tiers', icon: 'Star', entries: [] },
  ] },
  { id: 'spots', title: 'Spots', short: 'Spots', icon: 'Trees', tint: 'leaf', blurb: '', blocks: [
    { id: 'spots', type: 'checklist', title: 'Spots', icon: 'Trees', entries: [entry(4, 'Tall Grass'), { ...entry(5, 'Heading'), header: true }] },
    { id: 'howto', type: 'guide', title: 'How to', icon: 'BookOpen', entries: [entry(6, 'Light the tower')] },
  ] },
] as unknown as Page[];
const shelves = shelvesOf(pages);

test('a map is read without anything that is not a pin, and written back the same', () => {
  const saved = { base: 'places', pins: [{ x: 10, y: 20.5, card: card(1), label: '  My   farm ' }, { x: 5, y: 5, block: 'spots' }] };
  const m = readMap({ ...saved, pins: [...saved.pins, null, { x: 'a', y: 1, card: card(1) }, { x: 1, y: 1 }, { x: 1, y: 1, card: card(1), block: 'spots' }, { x: 1, y: 1, card: 'nope' }] });
  assert.equal(m.pins.length, 2);
  assert.notEqual(m.pins[0].id, m.pins[1].id);
  assert.deepEqual(toSaved(m), { base: 'places', pins: [{ x: 10, y: 20.5, card: card(1), label: 'My farm' }, { x: 5, y: 5, block: 'spots' }] });
  assert.deepEqual(toSaved(readMap('junk')), { pins: [] });
});

test('what can be pinned: entries and Blocks, never a tier list or a heading, and never a picture', () => {
  assert.deepEqual(shelves.map((s) => s.block), ['cast', 'spots', 'howto']);
  assert.deepEqual(shelves[1].things.map((t) => t.n), ['Tall Grass']);
  assert.ok(!JSON.stringify(shelves).includes('x.webp'));
  const all = thingsByKey('demo', shelves);
  assert.equal(all.get(`card:${card(1)}`)?.symbol, 'Flame');
  assert.equal(all.get(`card:${card(1)}`)?.href, '/g/demo/cast?e=cast.ember');
  assert.equal(all.get(`card:${card(2)}`)?.symbol, undefined);
  assert.equal(all.get(`card:${card(6)}`)?.href, '/g/demo/spots#howto-light-the-tower');
  assert.equal(all.get('block:spots')?.href, '/g/demo/spots#spots');
});

test('the picker narrows by Block and by typing, and keeps spoilers out', () => {
  assert.deepEqual(picksFor('demo', shelves, null, '', false).list, []);
  assert.deepEqual(picksFor('demo', shelves, 'cast', '', false).list.map((t) => t.name), ['Friends', 'Ember', 'Gale']);
  assert.equal(picksFor('demo', shelves, 'cast', '', false).hidden, 1);
  assert.deepEqual(picksFor('demo', shelves, null, 'grass', false).list.map((t) => t.name), ['Tall Grass']);
  assert.deepEqual(picksFor('demo', shelves, 'cast', 'grass', false).list, []);
  assert.equal(picksFor('demo', shelves, null, 'traitor', false).hidden, 1);
  assert.equal(picksFor('demo', shelves, null, 'traitor', true).list.length, 1);
});

test('new pins land apart, on the map', () => {
  const pins: { x: number; y: number }[] = [];
  for (let i = 0; i < 50; i++) pins.push(freeSpot(pins));
  assert.deepEqual(pins[0], { x: 50, y: 50 });
  for (const [i, a] of pins.entries()) {
    assert.ok(a.x >= 0 && a.x <= 100 && a.y >= 0 && a.y <= 100);
    for (const b of pins.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, (a.y - b.y) * 0.8) >= 8.9);
  }
});

test("errors are the database's own words, or say what to do", () => {
  assert.equal(mapError('Your map is full: 200 pins at most.'), 'Your map is full: 200 pins at most.');
  assert.match(mapError('TypeError: Failed to fetch'), /kept on this device/);
});
