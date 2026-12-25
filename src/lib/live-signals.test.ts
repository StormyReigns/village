import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { allowance, paced } from './live-signals.ts';

test('a flood of signals is acted on once per gap, and the last one always is', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const at: number[] = [], t0 = Date.now();
  const p = paced(() => at.push(Date.now() - t0), 5000, 300);
  // Every 100 ms for 12 seconds.
  for (let i = 0; i < 120; i++) { p.call(); mock.timers.tick(100); }
  for (let i = 0; i < 100; i++) mock.timers.tick(100);
  assert.deepEqual(at, [300, 5300, 10_300, 15_300]);
  // After a quiet while, one is acted on right away again.
  mock.timers.tick(60_000);
  const before = at.length;
  p.call(); mock.timers.tick(300);
  assert.equal(at.length, before + 1);
  // Leaving the chat drops what was waiting.
  p.call(); p.stop(); mock.timers.tick(10_000);
  assert.equal(at.length, before + 1);
  mock.timers.reset();
});

test('an allowance fills up again', () => {
  const ok = allowance(2, 1000);
  assert.deepEqual([ok(0), ok(10), ok(20), ok(999), ok(1000), ok(1001), ok(1002)], [true, true, false, false, true, true, false]);
});
