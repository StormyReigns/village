// Run with: npm test
process.env.TZ = 'America/New_York';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block } from '../data/pages/types.ts';
import { dayOf, inUse, nextText, oldMarks, overText, periodAt, startsOver, tickKey } from './starts-over.ts';

const daily = { every: 'day' as const, at: 5 };
const at = (s: string) => new Date(s);
const list = (over?: unknown, type = 'checklist') => ({ type, fields: [{ key: 'Before', label: 'Deadline', kind: 'when', off: true, over }] }) as unknown as Pick<Block, 'type' | 'fields'>;

test('only a Checklist set up to starts over, and a strange hour or day falls back', () => {
  assert.equal(startsOver(list()), undefined);
  assert.equal(startsOver({ type: 'checklist' }), undefined);
  assert.equal(startsOver(list(daily, 'timeline')), undefined);
  assert.equal(startsOver(list({ every: 'hour', at: 1 })), undefined);
  assert.deepEqual(startsOver(list(daily)), daily);
  assert.deepEqual(startsOver(list({ every: 'week', at: 99, day: 12, utc: true })), { every: 'week', at: 0, day: 1, utc: true });
});

test("a day begins at its hour, by the player's clock", () => {
  assert.equal(periodAt(daily, at('2026-12-27T04:59:59')).id, '2026-12-26');
  const p = periodAt(daily, at('2026-12-27T05:00:00'));
  assert.deepEqual([p.id, p.before, +p.next], ['2026-12-27', '2026-12-26', +at('2026-12-28T05:00:00')]);
  assert.equal(+periodAt(daily, at('2026-12-27T04:00:00')).next, +at('2026-12-27T05:00:00'));
  assert.equal(periodAt(daily, at('2027-01-01T02:00:00')).id, '2026-12-31', 'over a new year');
  assert.equal(periodAt({ every: 'day', at: 0 }, at('2026-12-27T00:00:00')).id, '2026-12-27');
});

test('clock changes neither skip a day nor repeat one', () => {
  for (const d of ['2026-03-08', '2026-11-01']) {
    assert.equal(periodAt(daily, at(`${d}T04:59:00`)).id < d, true);
    assert.equal(periodAt(daily, at(`${d}T05:00:00`)).id, d);
    assert.equal(periodAt(daily, at(`${d}T04:00:00`)).next.getHours(), 5);
  }
});

test('a week begins on its day', () => {
  const fri = { every: 'week' as const, at: 5, day: 5 }; // 2026-12-25 is a Friday
  assert.equal(periodAt(fri, at('2026-12-25T04:59:00')).id, '2026-12-18');
  for (const t of ['2026-12-25T05:00:00', '2026-12-27T12:00:00', '2027-01-01T04:00:00']) {
    const p = periodAt(fri, at(t));
    assert.deepEqual([p.id, p.before, +p.next], ['2026-12-25', '2026-12-18', +at('2027-01-01T05:00:00')]);
  }
});

test('one moment for everyone goes by UTC, whatever the clock here says', () => {
  const p = periodAt({ every: 'day', at: 15, utc: true }, at('2026-12-27T14:59:00Z'));
  assert.deepEqual([p.id, p.next.toISOString()], ['2026-12-26', '2026-12-27T15:00:00.000Z']);
  assert.equal(periodAt({ every: 'day', at: 15, utc: true }, at('2026-12-27T15:00:00Z')).id, '2026-12-27');
  assert.equal(nextText({ every: 'day', at: 15, utc: true }, p.next, 'en-US').replace(/\s/g, ' '), 'Starts over at 10:00 AM', 'said by the clock here');
});

test("a tick is kept for its day, and only this list's days count", () => {
  assert.equal(tickKey('today', 'stamp'), 'today.stamp');
  assert.equal(tickKey('today', 'stamp', '2026-12-27'), 'today.stamp@2026-12-27');
  assert.equal(dayOf('today.stamp@2026-12-27', 'today'), '2026-12-27');
  assert.equal(dayOf('today.stamp', 'today'), undefined);
  assert.equal(dayOf('today-2.stamp@2026-12-27', 'today'), undefined);
  assert.equal(inUse(['got:today.x', 'today.stamp'], 'today'), false);
  assert.equal(inUse(['today.stamp@2026-01-01'], 'today'), true);
});

test('old days are thrown away once today has a tick, the day before never', () => {
  const p = { id: '2026-12-27', before: '2026-12-26' };
  const old = ['today.a@2026-12-20', 'today.b@2026-12-26', 'other.a@2026-12-20', 'today.a', 'got:x.y'];
  assert.deepEqual(oldMarks(old, 'today', p), [], 'nothing today yet: the list still counts as in use');
  assert.deepEqual(oldMarks([...old, 'today.c@2026-12-27', 'today.d@2026-12-28'], 'today', p), ['today.a@2026-12-20']);
});

test('in words', () => {
  assert.equal(overText(daily), "every day at 5:00 am, by the player's clock");
  assert.equal(overText({ every: 'week', at: 15, day: 2, utc: true }), 'every Tuesday at 3:00 pm UTC, for everyone at once');
  assert.equal(nextText({ every: 'week', at: 5, day: 5 }, at('2027-01-01T05:00:00'), 'en-US').replace(/\s/g, ' '), 'Starts over Friday at 5:00 AM');
});
