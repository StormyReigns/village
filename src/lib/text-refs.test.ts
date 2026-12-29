// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromBox, plainTextRefs, refMark, splitStep, splitTextRefs, textRefsIn, toBox } from './text-refs.ts';

const ONE = 'card:11111111-1111-4111-8111-111111111111~aaaaaa', TWELVE = 'card:11111111-1111-4111-8111-111111111111~bbbbbb';
const text = `See ${refMark({ label: 'Water Temple, step 1', key: ONE })}, then ${refMark({ label: 'Water Temple, step 12', key: TWELVE })}.`;

test('a link in a guide reads as its name where nothing is looked up', () => {
  assert.equal(plainTextRefs(text), 'See Water Temple, step 1, then Water Temple, step 12.');
  assert.deepEqual(textRefsIn(text).map((r) => r.key), [ONE, TWELVE]);
  assert.deepEqual(splitTextRefs('No [[links|here]] at all'), [{ text: 'No [[links|here]] at all' }]);
  assert.deepEqual(splitStep(ONE), { key: 'card:11111111-1111-4111-8111-111111111111', step: 'aaaaaa' });
  assert.deepEqual(splitStep('block:units'), { key: 'block:units' });
});

test('in the box it is "#Name" as it is called now, and goes back as the same link', () => {
  const box = toBox(text);
  assert.equal(box.text, 'See #Water Temple, step 1, then #Water Temple, step 12.');
  assert.equal(fromBox(box.text, box.picked), text);
  // Moved since: the box says the new number, and the link is to the same step.
  const now = toBox(text, (k) => (k === ONE ? 'The well, step 4' : null));
  assert.equal(now.text, 'See #The well, step 4, then #Water Temple, step 12.');
  assert.deepEqual(textRefsIn(fromBox(now.text, now.picked)).map((r) => r.key), [ONE, TWELVE]);
});

test('a name that is typed over is only words, and two things by one name never swap', () => {
  const box = toBox(text);
  assert.deepEqual(textRefsIn(fromBox(box.text.replace('step 12', 'step 123'), box.picked)).map((r) => r.key), [ONE]);
  const twins = `${refMark({ label: 'Beth', key: 'card:a' })} ${refMark({ label: 'Beth', key: 'card:b' })}`, b = toBox(twins);
  assert.equal(fromBox(b.text, b.picked), twins);
  assert.equal(refMark({ label: 'A [odd] | name', key: 'card:a' }), '[[A odd name|card:a]]');
});
