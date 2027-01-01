import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { AVATAR_CARD } from './avatar-card.ts';
import { HOLD_MOTION, HOME_MOTION } from './home-motion.ts';
import { MOVE } from './motion.ts';

test('the stylesheet moves as the code does', () => {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const has = (name: string) => new RegExp(`--move-${name}: ([^;]+);`).exec(css)?.[1];
  assert.equal(has('ease'), MOVE.ease);
  assert.equal(has('small'), `${MOVE.smallMs}ms`);
  assert.equal(has('open'), `${MOVE.openMs}ms`);
  assert.equal(has('back'), `${MOVE.backMs}ms`);
  assert.equal(has('hint'), `${MOVE.hintMs}ms`);
});

test('sheets, the lift, the avatar card and hints share it', () => {
  assert.equal(HOME_MOTION.ease, MOVE.ease);
  assert.deepEqual([HOME_MOTION.sheetMs, HOLD_MOTION.openMs, AVATAR_CARD.slideMs], [MOVE.openMs, MOVE.openMs, MOVE.openMs]);
  assert.equal(HOME_MOTION.menuMs, MOVE.smallMs);
  assert.equal(HOLD_MOTION.closeMs, MOVE.backMs);
  assert.equal(HOME_MOTION.idleHintMs, MOVE.hintMs);
});

test('a scroll in code never glides for someone who asked for less motion: glide(), not smooth by hand', () => {
  const src = new URL('../', import.meta.url);
  const bad = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
    .flatMap((f) => readFileSync(new URL(encodeURI(f), src), 'utf8').split('\n').filter((l) => /behavior.*'smooth'/.test(l) && !/reduce/.test(l)).map((l) => `${f}: ${l.trim()}`));
  assert.deepEqual(bad, []);
});
