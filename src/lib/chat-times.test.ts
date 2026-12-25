import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_TIMES, pausedBetween, timeWords } from './chat-times.ts';

const at = (h: number, m = 0, day = 24) => new Date(2026, 11, day, h, m).toISOString();

test('a pause counts from the setting on', () => {
  assert.equal(CHAT_TIMES.gapMinutes, 15);
  assert.equal(pausedBetween(at(20, 0), at(20, 5)), false);
  assert.equal(pausedBetween(at(20, 0), at(20, 14)), false);
  assert.equal(pausedBetween(at(20, 0), at(20, 15)), true);
  assert.equal(pausedBetween(at(23, 50, 23), at(0, 10)), true);
});

test('the words: tonight, today, yesterday, then the date', () => {
  const now = new Date(2026, 11, 24, 21, 0), day = (iso: string) => timeWords(iso, now).day;
  assert.equal(day(at(20, 42)), 'Tonight');
  assert.equal(day(at(17, 59)), 'Today');
  assert.equal(day(at(20, 42, 23)), 'Yesterday');
  assert.match(day(at(9, 5, 14)), /14/);
  assert.match(day(new Date(2025, 10, 10, 9).toISOString()), /2025/);
  assert.match(timeWords(at(20, 42), now).time, /42/);
});
