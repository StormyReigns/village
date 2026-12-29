// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrive, jumped, stoppedAt } from './walk-place.ts';

const steps = Array.from({ length: 12 }, (_, i) => `step${String(i + 1).padStart(2, '0')}`);
const read = (p: ReturnType<typeof arrive>, ...ids: number[]) => ids.reduce((x, n) => stoppedAt(steps, x, steps[n - 1]), p);

test('reading keeps your place, and coming back offers it', () => {
  const p = read(arrive(steps, null, null), 2, 3, 7);
  assert.deepEqual(p, { place: 'step07', offer: null, read: 0 });
  assert.equal(arrive(steps, p.place, null).offer, 'step07');
  // Not at the first step, nor when the link already goes there, nor once that step is gone.
  assert.equal(arrive(steps, 'step01', null).offer, null);
  assert.equal(arrive(steps, 'step07', 'step07').offer, null);
  assert.deepEqual(arrive(steps, 'gone00', null), { place: null, offer: null, read: 0 });
});

test('a look at another step from a link leaves your place alone', () => {
  const p = read(arrive(steps, 'step07', 'step10'), 11, 10);
  assert.deepEqual([p.place, p.offer], ['step07', 'step07']);
  // Back at it by scrolling: nothing to offer.
  assert.equal(read(p, 7).offer, null);
});

test('reading on past it moves your place, looking back never does', () => {
  assert.deepEqual(read(arrive(steps, 'step07', null), 8, 9, 10), { place: 'step10', offer: null, read: 0 });
  assert.equal(read(arrive(steps, 'step07', null), 2, 3, 4, 5).place, 'step07');
});

test('jumping offers the step you were on, and a second jump keeps the first one', () => {
  const p = jumped(steps, read(arrive(steps, null, null), 5), 'step05', 'step09');
  assert.deepEqual([p.place, p.offer], ['step05', 'step05']);
  assert.equal(jumped(steps, p, 'step09', 'step02').offer, 'step05');
  assert.equal(jumped(steps, p, 'step09', 'step05').offer, null);
  assert.equal(jumped(steps, arrive(steps, null, null), 'step01', 'step09').offer, null);
});
