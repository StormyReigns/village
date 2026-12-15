// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeFor, touchKind } from './tip.ts';

test('on touch, a control acts on a tap and explains on a hold; anything else explains on a tap', () => {
  assert.equal(touchKind({ control: 'other' }), 'hold');
  assert.equal(touchKind({ control: null }), 'tap');
  // An (i) button exists only to explain.
  assert.equal(touchKind({ control: 'other', explain: true }), 'tap');
});

test('links and drag handles have no tip on touch (the phone owns their long-press)', () => {
  assert.equal(touchKind({ control: 'link' }), 'none');
  assert.equal(touchKind({ control: null, mouseOnly: true }), 'none');
  assert.equal(touchKind({ control: 'other', explain: true, mouseOnly: true }), 'none');
});

test('a touch tip goes to the screen edge farther from the finger', () => {
  assert.equal(edgeFor(700, 800), 'top');
  assert.equal(edgeFor(100, 800), 'bottom');
});
