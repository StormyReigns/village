// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fanLine, madeByLine, makersOf, tidyMadeBy } from './made-by.ts';

const g = (madeBy?: string) => ({ shortTitle: 'Spire', madeBy });

test('who made a game reads as a sentence, however it was typed', () => {
  assert.equal(madeByLine(g('Tall Order, published by Big House')), 'Spire is made by Tall Order, published by Big House.');
  assert.equal(madeByLine(g('published by Big House')), 'Spire is published by Big House.');
  assert.equal(madeByLine(g('Published by Big House')), 'Spire is published by Big House.');
  assert.equal(madeByLine(g('Made by  Tall Order ')), 'Spire is made by Tall Order.');
  assert.equal(madeByLine(g('Tall Order Co., Ltd.')), 'Spire is made by Tall Order Co., Ltd.');
});

test('a game that does not say gets the plain fan-made line, never a blank or "Unknown"', () => {
  for (const none of [undefined, '', '  ']) {
    assert.equal(madeByLine(g(none)), null);
    assert.equal(fanLine(g(none)), 'Village is a fan-made companion to Spire, not affiliated with its makers.');
  }
  assert.equal(tidyMadeBy('  '), null);
});

test("the front page's foot names only the games that say, and the first few", () => {
  assert.deepEqual(makersOf([g('A Co'), g(), g('B Co')]), ['Spire is made by A Co.', 'Spire is made by B Co.']);
  assert.equal(makersOf(Array.from({ length: 9 }, () => g('A Co'))).length, 6);
});
