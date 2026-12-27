import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Entry } from '../data/pages/types.ts';
import { pairsFor, sharedText } from './pairs.ts';

const e = (name: string, likes: string, home = 'Bright', more: Partial<Entry> = {}) => ({ id: name.toLowerCase(), name, sections: [], categories: { Likes: likes, Home: home }, ...more }) as Entry;
const f = { key: 'Likes', pairs: { label: 'Good housemates', same: 'Home' } };
const names = (ps: { entry: Entry }[]) => ps.map((p) => p.entry.name);
const me = e('Pika', 'Rides\nGlass\nToys');

test('the most shared come first, only with the same home, never itself', () => {
  const all = [me, e('One', 'Toys'), e('Two', 'glass\nRides'), e('Three', 'Rides\nGlass\nToys'), e('Far', 'Rides\nGlass\nToys', 'Dark'), e('None', 'Fire')];
  assert.deepEqual(names(pairsFor(me, all, f)), ['Three', 'Two', 'One']);
  // In this entry's own order and spelling.
  assert.deepEqual(pairsFor(me, all, f)[1].shared, ['Rides', 'Glass']);
  assert.deepEqual(names(pairsFor(me, all, { key: 'Likes', pairs: { label: 'x' } })), ['Three', 'Far', 'Two', 'One']);
});

test('sharing one thing is left out once four share more', () => {
  const two = ['A', 'B', 'C', 'D'].map((n) => e(n, 'Rides\nToys'));
  assert.deepEqual(names(pairsFor(me, [e('One', 'Toys'), ...two], f)), ['A', 'B', 'C', 'D']);
  assert.deepEqual(names(pairsFor(me, [e('One', 'Toys'), ...two.slice(1)], f)), ['B', 'C', 'D', 'One']);
});

test('the ones the player has come first', () => {
  const all = [e('Three', 'Rides\nGlass\nToys'), e('Two', 'Rides\nToys')];
  assert.deepEqual(names(pairsFor(me, all, f, (x) => x.name === 'Two')), ['Two', 'Three']);
});

test('spoilers and headers stay out, and an entry without the tag or a home has none', () => {
  const all = [e('Secret', 'Rides\nToys', 'Bright', { spoiler: true }), e('Band', 'Rides\nToys', 'Bright', { header: true })];
  assert.deepEqual(pairsFor(me, all, f), []);
  assert.deepEqual(pairsFor(e('Blank', ''), [me], f), []);
  assert.deepEqual(pairsFor(e('Homeless', 'Rides', ''), [me], f), []);
});

test('what they share, in a few words', () => {
  assert.equal(sharedText(['Rides']), 'Rides');
  assert.equal(sharedText(['Rides', 'Toys']), 'Rides and Toys');
  assert.equal(sharedText(['Rides', 'Toys', 'Glass']), 'Rides, Toys and Glass');
  assert.equal(sharedText(['Rides', 'Toys', 'Glass', 'Fire']), 'Rides, Toys and 2 more');
});
