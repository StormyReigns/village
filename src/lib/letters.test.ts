import { test } from 'node:test';
import assert from 'node:assert/strict';
import { letterOf, letterSteps } from './letters.ts';

test('the letter a name is under', () => {
  assert.deepEqual(['Abra', 'éclair', ' zubat', '3-D Printer', 'ピカチュウ', ''].map(letterOf), ['A', 'E', 'Z', '#', '#', '#']);
});

test('the steps follow the list, and count', () => {
  const list = ['100 Club', 'Abra', 'Élan', 'Eve', 'Zed'].map((name, i) => ({ id: `e${i}`, name }));
  assert.deepEqual(letterSteps(list), [{ letter: '#', n: 1, first: 'e0' }, { letter: 'A', n: 1, first: 'e1' }, { letter: 'E', n: 2, first: 'e2' }, { letter: 'Z', n: 1, first: 'e4' }]);
  assert.deepEqual(letterSteps([...list].reverse()).map((s) => s.letter), ['Z', 'E', 'A', '#']);
  assert.deepEqual(letterSteps([]), []);
});
