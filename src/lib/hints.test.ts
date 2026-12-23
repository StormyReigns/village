import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinCounts, mayShow } from './hints.ts';

test('a hint shows up to its limit, and never once done', () => {
  assert.equal(mayShow(undefined, 3), true);
  assert.equal(mayShow({ shown: 2, done: false }, 3), true);
  assert.equal(mayShow({ shown: 3, done: false }, 3), false);
  assert.equal(mayShow({ shown: 0, done: true }, 3), false);
});

test("the device's and the account's counts join to whichever has seen more", () => {
  assert.deepEqual(joinCounts({ a: { shown: 1, done: false } }, { a: { shown: 2, done: false }, b: { shown: 0, done: true } }),
    { a: { shown: 2, done: false }, b: { shown: 0, done: true } });
  assert.deepEqual(joinCounts({ a: { shown: 1, done: true } }, { a: null }), { a: { shown: 1, done: true } });
  assert.deepEqual(joinCounts({}, 'nonsense'), {});
});
