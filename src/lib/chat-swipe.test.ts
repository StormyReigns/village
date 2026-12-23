import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeaderSwipe, SWIPE } from './chat-swipe.ts';

const WIDTH = 390;
/** A straight drag from x0 by (dx, dy) over `ms`. */
function drag(dx: number, dy = 0, ms = 400, x0 = 190) {
  const s = new HeaderSwipe(x0, 100, 0, WIDTH);
  for (let i = 1; i <= 10; i++) s.move(x0 + (dx * i) / 10, 100 + (dy * i) / 10);
  return s.end(x0 + dx, 100 + dy, ms);
}

test('right goes back, left goes forward', () => {
  assert.equal(drag(SWIPE.minPx), 'back');
  assert.equal(drag(-SWIPE.minPx), 'forward');
});

test('a short drag does nothing unless it is quick', () => {
  assert.equal(drag(SWIPE.minPx - 1, 0, 400), 'none');
  assert.equal(drag(SWIPE.flickPx, 0, SWIPE.flickPx / SWIPE.flickSpeed), 'back');
  assert.equal(drag(SWIPE.flickPx - 1, 0, 20), 'none');
});

test('a tap, a scroll and a slanted drag are not swipes', () => {
  assert.equal(drag(3), 'none');
  assert.equal(drag(10, 120), 'none');
  assert.equal(drag(60, 40), 'none');
});

test('a drag that began upright stays a scroll', () => {
  const s = new HeaderSwipe(190, 100, 0, WIDTH);
  s.move(191, 112);
  assert.equal(s.owner, 'other');
  assert.equal(s.end(290, 112, 300), 'none');
});

test('the edges are the phone’s own', () => {
  assert.equal(drag(120, 0, 200, SWIPE.edgePx - 1), 'none');
  assert.equal(drag(-120, 0, 200, WIDTH - SWIPE.edgePx + 1), 'none');
  assert.equal(drag(120, 0, 200, SWIPE.edgePx), 'back');
});

test('pulling back before lifting cancels it', () => {
  const s = new HeaderSwipe(190, 100, 0, WIDTH);
  s.move(270, 100);
  assert.equal(s.end(200, 100, 500), 'none');
});
