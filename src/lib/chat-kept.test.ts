import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetPage, keep, KEPT, recall, saveKept } from './chat-kept.ts';

const box = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); },
} });
const DAY = 86_400_000;

test('kept for the page at once, and on the device for a week', () => {
  keep('a', { n: 1 });
  assert.deepEqual(recall('a'), { n: 1 });
  saveKept(1000);
  forgetPage();
  assert.deepEqual(recall('a', 1000 + 6 * DAY), { n: 1 });
  forgetPage();
  assert.equal(recall('a', 1000 + 8 * DAY), null);
  assert.equal(recall('never'), null);
});

test('the device keeps the newest, and nothing huge', () => {
  forgetPage(); box.clear();
  for (let i = 0; i < KEPT.onDevice + 3; i++) keep(`c${i}`, i + 1);
  keep('big', 'x'.repeat(KEPT.maxChars));
  saveKept();
  forgetPage();
  assert.equal(recall('c0'), null);
  assert.equal(recall('c3'), 4);
  assert.equal(recall('big'), null);
  assert.equal([...box.keys()].filter((k) => k.startsWith('village:kept:')).length, KEPT.onDevice);
});

test('a broken copy reads as nothing', () => {
  forgetPage(); box.clear();
  box.set('village:kept', '{');
  assert.equal(recall('a'), null);
  keep('a', 1); saveKept(); forgetPage();
  box.set('village:kept:a', '{');
  assert.equal(recall('a'), null);
});
