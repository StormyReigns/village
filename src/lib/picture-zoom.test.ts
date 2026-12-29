// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ZOOM, atRest, fitted, hold, zoomBy } from './picture-zoom.ts';

const phone = { w: 390, h: 844 };

test('a picture opens whole, in the middle, and a small one is never blown up', () => {
  const fit = fitted(phone, { w: 1600, h: 900 });
  assert.equal(fit.w, 358);
  assert.equal(Math.round(fit.h), 201);
  const v = atRest(phone, fit);
  assert.equal(v.x, 16);
  assert.equal(Math.round(v.y), Math.round((844 - fit.h) / 2));
  assert.deepEqual(fitted(phone, { w: 200, h: 100 }), { w: 200, h: 100 });
  // Taller than the screen's shape: its height decides.
  assert.equal(fitted(phone, { w: 900, h: 3000 }).h, 812);
});

test('pinching keeps the spot under the fingers there, once the picture fills the screen that way', () => {
  const fit = fitted(phone, { w: 1600, h: 900 }), at = { x: 120, y: 422 };
  const v = zoomBy(atRest(phone, fit), 3, at, phone, fit);
  assert.equal(v.scale, 3);
  assert.ok(Math.abs((at.x - v.x) / v.scale - (at.x - 16)) < 0.001);
});

test('never smaller than whole, never closer than the most, never dragged off its own edge', () => {
  const fit = fitted(phone, { w: 1600, h: 900 }), rest = atRest(phone, fit);
  assert.deepEqual(zoomBy(rest, 0.2, { x: 10, y: 10 }, phone, fit), rest);
  assert.equal(zoomBy(rest, 100, { x: 10, y: 10 }, phone, fit).scale, MAX_ZOOM);
  const far = hold({ scale: 2, x: 5000, y: 5000 }, phone, fit);
  assert.equal(far.x, 0);
  assert.equal(hold({ scale: 2, x: -5000, y: 0 }, phone, fit).x, 390 - fit.w * 2);
  // Still shorter than the screen: it stays in the middle, up and down.
  assert.equal(far.y, (844 - fit.h * 2) / 2);
});
