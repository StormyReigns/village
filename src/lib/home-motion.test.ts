import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_MOTION, follow, hintStrength, homeMotionCss, nextHint } from './home-motion.ts';

test('a dragged thing follows the finger like a rubber band, never past its limit', () => {
  assert.equal(follow(0), 0);
  assert.ok(Math.abs(follow(5) - 5 * HOME_MOTION.followRatio) < 0.2, 'close to the ratio for small drags');
  assert.ok(follow(400) < HOME_MOTION.followMaxPx && follow(400) > HOME_MOTION.followMaxPx - 0.1);
  assert.ok(follow(-400) > -HOME_MOTION.followMaxPx);
});

test('a swipe hint shows from halfway and is full at the swipe', () => {
  assert.equal(hintStrength(19, 40), 0);
  assert.equal(hintStrength(20, 40), 0);
  assert.equal(hintStrength(30, 40), 0.5);
  assert.equal(hintStrength(-40, 40), 1);
  assert.equal(hintStrength(90, 40), 1);
});

test('the idle hint takes turns and never shows a gesture already used', () => {
  assert.equal(nextHint([], 0), 'up');
  assert.equal(nextHint([], 1), 'hold');
  assert.equal(nextHint([], 2), 'down');
  assert.equal(nextHint(['up'], 0), 'hold');
  assert.equal(nextHint(['up', 'hold'], 7), 'down');
  assert.equal(nextHint(['up', 'hold', 'down'], 0), null);
});

test('the timings reach CSS from one place', () => {
  assert.match(homeMotionCss, new RegExp(`--hm-release:${HOME_MOTION.releaseMs}ms`));
  assert.match(homeMotionCss, /--hm-hold-fill:\d+ms/);
});
