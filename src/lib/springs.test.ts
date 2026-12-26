import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STICK } from './home-motion.ts';
import { spring, step } from './springs.ts';

/** Runs it at 60 pictures a second until it rests: how long it took (ms) and how far it went. */
function run(s: ReturnType<typeof spring>, dt = 1 / 60) {
  let ms = 0, most = s.x;
  while (step(s, dt)) { ms += dt * 1000; most = Math.max(most, s.x); assert.ok(ms < 5000, 'it comes to rest'); }
  return { ms, most };
}

test('every part of the button comes to rest where it was sent, soon and without swinging', () => {
  for (const [name, numbers] of Object.entries(STICK.springs)) {
    const s = spring(numbers);
    s.to = 1;
    const { ms, most } = run(s);
    assert.equal(s.x, 1, name);
    assert.ok(ms < 900, `${name} took ${Math.round(ms)} ms`);
    // The arrow's hop is the one that bounces, a little.
    assert.ok(most < (name === 'hop' ? 1.2 : 1.1), `${name} went to ${most.toFixed(2)}`);
  }
});

test('a slow phone sees the same movement: long gaps never make it leap', () => {
  for (const numbers of Object.values(STICK.springs)) {
    const s = spring(numbers);
    s.to = 1;
    assert.ok(run(s, 0.2).most < 1.25);
  }
});

test('held by a finger it stays where it is put', () => {
  const s = spring(STICK.springs.x);
  s.held = true; s.x = 7; s.to = 0;
  assert.equal(step(s, 0.016), false);
  assert.equal(s.x, 7);
});
