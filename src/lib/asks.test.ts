// Run with: npm test
// Asks (Build 20): the browser matches names the way the database does (game_name_key in start_game.sql).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askKey, askName, canAsk, wantWords, wantedOrder } from './asks.ts';

test('names that differ only in case, spacing or punctuation are one game', () => {
  assert.equal(askKey('Elden Ring'), 'eldenring');
  assert.equal(askKey('  elden   ring '), 'eldenring');
  assert.equal(askKey('ELDEN-RING!'), 'eldenring');
  assert.equal(askKey('Hollow Knight: Silksong'), 'hollowknightsilksong');
  assert.equal(askName('  elden   ring '), 'elden ring');
});

test('what can be asked for', () => {
  assert.ok(canAsk('Hades II'));
  assert.ok(!canAsk('x'));
  assert.ok(!canAsk('!!!'));
  assert.ok(!canAsk('y'.repeat(81)));
});

test('the count in words', () => {
  assert.equal(wantWords(4, 'Elden Ring'), '4 players want Elden Ring');
  assert.equal(wantWords(1, ' Hades  II'), '1 player wants Hades II');
});

test('most wanted: most asks first, at most five', () => {
  const list = [
    { name: 'B', name_key: 'b', asks: 2 }, { name: 'A', name_key: 'a', asks: 2 }, { name: 'C', name_key: 'c', asks: 9 },
    { name: 'D', name_key: 'd', asks: 1 }, { name: 'E', name_key: 'e', asks: 1 }, { name: 'F', name_key: 'f', asks: 1 },
  ];
  assert.deepEqual(wantedOrder(list).map((w) => w.name), ['C', 'A', 'B', 'D', 'E']);
  assert.deepEqual(wantedOrder([]), []);
});
