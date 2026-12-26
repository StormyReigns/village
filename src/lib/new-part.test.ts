import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newLine, newSince, opening } from './new-part.ts';

test('a chat opens at its first new message, or its newest', () => {
  assert.equal(opening(5, [3, 6, 8], 'chat'), 6);
  assert.equal(opening(8, [3, 6, 8], 'post'), 'newest');
  assert.equal(opening(5, [], 'post'), 'newest');
});

test('one never opened starts at the question; the main chat at its newest', () => {
  assert.equal(opening(0, [3, 6], 'post'), 'start');
  assert.equal(opening(0, [3, 6], 'chat'), 'start');
  assert.equal(opening(0, [3, 6], 'main'), 'newest');
});

test('while the mark is not known, only a post starts at the question', () => {
  assert.equal(opening(undefined, [3], 'post'), 'start');
  assert.equal(opening(undefined, [3], 'chat'), 'newest');
});

test('only what came since the last visit is tinted, nothing on a first one', () => {
  assert.equal(newSince(5, 8), 5);
  assert.equal(newSince(0, 8), 8);
  assert.equal(newSince(null, 8), 8);
});

test('"New" goes above the first new message, when something old is above it', () => {
  assert.equal(newLine(5, [3, 5, 6, 8], [3, 6, 8]), 6);
  // 6 is your own.
  assert.equal(newLine(5, [3, 5, 6, 8], [3, 8]), 8);
  assert.equal(newLine(8, [3, 8], [3, 8]), null);
  assert.equal(newLine(0, [3, 8], [3, 8]), null);
  assert.equal(newLine(2, [3, 8], [3, 8]), null);
});
