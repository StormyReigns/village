// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAP, placeTip, touchKind } from './tip.ts';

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

const screen = { width: 375, height: 800 };
const bubble = { width: 120, height: 40 };

test('a touch tip sits just above what was tapped, clear of the finger, and below when there is no room', () => {
  const mid = placeTip({ left: 100, top: 400, width: 30, height: 20 }, bubble, screen, true);
  assert.equal(mid.below, false);
  assert.equal(mid.y, 400 - 40 - GAP);
  const top = placeTip({ left: 100, top: 30, width: 30, height: 20 }, bubble, screen, true);
  assert.equal(top.below, true);
  assert.equal(top.y, 50 + GAP);
});

test('a mouse tip sits below, and above near the bottom of the screen; both stay on screen', () => {
  assert.equal(placeTip({ left: 100, top: 400, width: 30, height: 20 }, bubble, screen, false).below, true);
  assert.equal(placeTip({ left: 100, top: 760, width: 30, height: 20 }, bubble, screen, false).below, false);
  const edge = placeTip({ left: 360, top: 400, width: 10, height: 20 }, bubble, screen, false);
  assert.equal(edge.x, 375 - 120 - 8);
  // The pointer still points at the thing.
  assert.equal(edge.nose, 365 - edge.x);
});
