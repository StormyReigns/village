import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardAt } from './place-row.ts';

// Forty cards of 200 px, 10 apart, in a row 340 px wide.
const middles = Array.from({ length: 40 }, (_, i) => i * 210 + 100), whole = 40 * 210 - 10, seen = 340;

test('the first card at the start, the last at the end, past either end too', () => {
  assert.equal(cardAt(middles, 0, seen, whole), 0);
  assert.equal(cardAt(middles, -30, seen, whole), 0);
  assert.equal(cardAt(middles, whole - seen, seen, whole), 39);
  assert.equal(cardAt(middles, whole - seen + 30, seen, whole), 39);
});

test('halfway along, the one in the middle of the screen', () => {
  const at = middles[20] - seen / 2;
  assert.equal(cardAt(middles, at, seen, whole), 20);
});

test('swiping from one end to the other stops on every card, in order', () => {
  const met = new Set<number>();
  let last = 0;
  for (let x = 0; x <= whole - seen; x += 5) { const i = cardAt(middles, x, seen, whole); assert.ok(i >= last && i - last <= 1, `${last} then ${i}`); last = i; met.add(i); }
  assert.equal(met.size, 40);
});

test('never one that is mostly out of view', () => {
  for (let x = 0; x <= whole - seen; x += 5) { const m = middles[cardAt(middles, x, seen, whole)]; assert.ok(m >= x && m <= x + seen, `at ${x}`); }
  // A short row, where the spot runs ahead of the scroll: the one it's judged by alone would be off the left edge.
  assert.equal(cardAt([104, 320, 536, 752, 968], 120, 340, 1072), 1);
});

test('a row that fits, and an empty one', () => {
  assert.equal(cardAt([100, 310], 0, 500, 410), 0);
  assert.equal(cardAt([], 0, 340, 340), -1);
});
