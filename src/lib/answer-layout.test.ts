// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxHeight, planAnswer } from './answer-layout.ts';

const recruit = { label: 'Recruit', lines: ['Cai: Support 2, Renown 7', 'Leda: Support 3, Renown 10', 'Dietrich: Support 3, Renown 8', 'Theodora: Support 1, Renown 6'] };
const joins = { label: 'Joins', lines: ['Appears around 5/29.'] };
const stats = { label: 'Stat Growths', items: ['HP', 'STR', 'MAG', 'SPD', 'DEX', 'DEF', 'RES', 'LCK', 'CHA'].map((short, i) => ({ short, value: 30 + i })) };
const all = (l: ReturnType<typeof planAnswer>) => l.columns.flat();

test('a unit fits whole: every route, when it joins, and its numbers, nothing cut', () => {
  const l = planAnswer([recruit, joins], stats, 1096, 280);
  assert.equal(all(l).length, 3);
  assert.deepEqual(all(l).find((b) => b.label === 'Recruit')?.lines, recruit.lines);
  assert.ok(l.size >= 20, `text size ${l.size}`);
  for (const col of l.columns) {
    const h = col.reduce((n, b, i) => n + (i ? 14 : 0) + boxHeight(b, l.colWidth, l.size), 0);
    assert.ok(h <= 280, `column ${h}px`);
  }
});

test('little to say gets big text in one column', () => {
  const l = planAnswer([joins], undefined, 1096, 280);
  assert.equal(l.columns.length, 1);
  assert.equal(l.size, 32);
});

test('too much to fit: the smallest text, and the longest answer says how many more', () => {
  const long = { label: 'Recruit', lines: Array.from({ length: 40 }, (_, i) => `Route ${i}: Support 3, Renown 10, after chapter 12 on hard mode`) };
  const l = planAnswer([long, joins], stats, 1096, 280);
  const r = all(l).find((b) => b.label === 'Recruit')!;
  assert.match(r.lines[r.lines.length - 1], /^\+\d+ more$/);
  assert.equal(Number(r.lines[r.lines.length - 1].match(/\d+/)![0]) + r.lines.length - 1, 40);
});
