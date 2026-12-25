import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readList, takeWin, withWin } from './wins.ts';

test('the newest wins are kept, each once', () => {
  assert.deepEqual(withWin(['a', 'b', 'c'], 'a', 3), ['b', 'c', 'a']);
  assert.deepEqual(withWin(['a', 'b', 'c'], 'd', 3), ['b', 'c', 'd']);
  assert.deepEqual(readList(['a', 1, null, 'b']), ['a', 'b']);
  assert.deepEqual(readList('a'), []);
});

test('a win is taken once per person', async () => {
  assert.equal(await takeWin('me', 'line:1'), true);
  assert.equal(await takeWin('me', 'line:1'), false);
  assert.equal(await takeWin('you', 'line:1'), true);
  assert.equal(await takeWin('me', 'best:1'), true);
});
