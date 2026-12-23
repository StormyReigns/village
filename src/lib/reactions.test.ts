// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { findReactions, MORE, QUICK, reactionFile, topReactions } from './reactions.ts';

test('the quick row has thumbs down, and every reaction fits the database (16 characters)', () => {
  assert.ok(QUICK.includes('👎'));
  for (const e of [...QUICK, ...MORE.flatMap((g) => g.items.map(([x]) => x))]) assert.ok(e.length <= 16, e);
});

test('More can be searched by plain words', () => {
  assert.ok(findReactions('heart').includes('❤️'));
  assert.ok(findReactions('yes').includes('👍'));
  assert.deepEqual(findReactions('zzzz-nothing'), []);
  assert.equal(findReactions('').length, MORE.reduce((n, g) => n + g.items.length, 0));
});

test("a forum's quick picks: its six most used, the starter set where it has fewer", () => {
  assert.deepEqual(topReactions([]), QUICK);
  assert.deepEqual(topReactions(['🔥', '🔥', '🐉']), ['🔥', '🐉', '👍', '👎', '❤️', '😂']);
  assert.deepEqual(topReactions(['🎉', '👍']).slice(0, 2), ['👍', '🎉'], 'a tie keeps the starter order');
  assert.deepEqual(topReactions(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'g']), ['g', 'a', 'b', 'c', 'd', 'e']);
});

test('every reaction on offer has its picture', () => {
  assert.equal(reactionFile('❤️'), '2764');
  assert.equal(reactionFile('👍'), '1f44d');
  for (const e of [...QUICK, ...findReactions('')]) assert.ok(existsSync(`public/reactions/${reactionFile(e)}.svg`), `${e} ${reactionFile(e)}`);
});
