// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GESTURE, HomeGesture } from './home-gesture.ts';

const at = (gliding = false) => new HomeGesture(100, 500, 0, gliding);

test('a quick touch that barely moves is a tap', () => {
  const g = at();
  g.move(103, 502);
  assert.equal(g.end(103, 502, 120), 'tap');
});

test('a slow press is not a tap', () => {
  assert.equal(at().end(100, 500, GESTURE.tapMaxMs + 10), 'none');
});

test('once a drag has started it is never a tap, even if the finger comes back', () => {
  const g = at();
  g.move(100, 490);
  assert.equal(g.end(100, 500, 100), 'none');
});

test('a short drag does nothing', () => {
  const g = at();
  g.move(100, 480);
  assert.equal(g.end(100, 480, 200), 'none');
});

test('a clear upright drag is a swipe, up or down', () => {
  assert.equal(at().end(100, 500 - GESTURE.swipeMinPx - 2, 200), 'swipe-up');
  assert.equal(at().end(100, 500 + GESTURE.swipeMinPx + 2, 200), 'swipe-down');
  // Slow is fine for a swipe: only the distance counts.
  assert.equal(at().end(104, 440, 900), 'swipe-up');
});

test('a mostly sideways drag is not a swipe', () => {
  assert.equal(at().end(160, 450, 200), 'none');
});

test('holding still becomes a hold, and then lifting does nothing more', () => {
  const g = at();
  assert.equal(g.holdDue(GESTURE.holdMs - 1), false);
  assert.equal(g.holdDue(GESTURE.holdMs), true);
  assert.equal(g.holdDue(GESTURE.holdMs + 50), false);
  assert.equal(g.end(100, 500, 700), 'none');
});

test('moving or a page scroll cancels the hold', () => {
  const moved = at();
  moved.move(100, 490);
  assert.equal(moved.holdDue(GESTURE.holdMs), false);
  const scrolled = at();
  scrolled.scrolled();
  assert.equal(scrolled.holdDue(GESTURE.holdMs), false);
  assert.equal(scrolled.end(100, 500, 100), 'none');
});

test('a touch that lands while the page glides only stops it', () => {
  const g = at(true);
  assert.equal(g.holdDue(GESTURE.holdMs), false);
  assert.equal(g.end(100, 500, 80), 'none');
  assert.equal(at(true).end(100, 400, 200), 'none');
});

test('a cancelled touch does nothing', () => {
  const g = at();
  g.cancel();
  assert.equal(g.end(100, 500, 50), 'none');
});
