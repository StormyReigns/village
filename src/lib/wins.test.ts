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

test('several wins are saved to the account at once, none over another', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved: string[][] = [];
  const account = { had: async () => ['line:7'], save: async (list: string[]) => saved.push(list) };
  assert.deepEqual(await Promise.all([takeWin('her', 'line:8', account), takeWin('her', 'line:9', account), takeWin('her', 'line:7', account)]), [true, true, false]);
  assert.deepEqual(saved, []);
  t.mock.timers.tick(1000);
  assert.deepEqual(saved, [['line:7', 'line:8', 'line:9']]);
  await takeWin('her', 'best:1', account);
  t.mock.timers.tick(1000);
  assert.deepEqual(saved[1], ['line:7', 'line:8', 'line:9', 'best:1']);
});
