// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION_RE, blockVersion, cardImagePath, clipBytes, entryVersion, firstSentence, hashVersion, isStale, newest, shortDate, shownEntries, tierLine, tierVersion, withVersion } from './share-version.ts';

const e = (id: string, revision: number, extra: object = {}) => ({ id, name: id, sections: [], categories: {}, ref: { card: `c-${id}`, revision }, ...extra });
const bytes = (s: string) => new TextEncoder().encode(s).length;

test('a version is 7 letters and digits, and steady', () => {
  assert.match(hashVersion(['a', 'b']), VERSION_RE);
  assert.equal(hashVersion(['a', 'b']), hashVersion(['a', 'b']));
  assert.notEqual(hashVersion(['a', 'b']), hashVersion(['ab']));
});

test('a Block\'s version changes with what a visitor sees, not with spoilers', () => {
  const block = { title: 'Units', intro: 'Who is who.', entries: [e('ana', 1), e('ben', 2), e('zed', 3, { spoiler: true })] };
  const v = blockVersion(block);
  assert.notEqual(blockVersion({ ...block, entries: [e('ana', 4), e('ben', 2), e('zed', 3, { spoiler: true })] }), v, 'an edit');
  assert.notEqual(blockVersion({ ...block, entries: [e('ana', 1)] , }), v, 'a removed entry');
  assert.notEqual(blockVersion({ ...block, title: 'People' }), v, 'a new title');
  assert.equal(blockVersion({ ...block, entries: [e('ana', 1), e('ben', 2), e('zed', 9, { spoiler: true })] }), v, 'a spoiler edit');
  assert.deepEqual(shownEntries({ entries: [e('a', 1), e('h', 1, { header: true }), e('s', 1, { spoiler: true })] }).map((x) => x.id), ['a']);
  assert.notEqual(entryVersion(e('ana', 1)), entryVersion(e('ana', 2)));
});

test('a tier list\'s version follows its tallies, in any order', () => {
  const a = new Map<string, Record<string, number>>([['c1', { s: 2, a: 1 }], ['c2', { b: 1 }]]);
  const b = new Map<string, Record<string, number>>([['c2', { b: 1 }], ['c1', { a: 1, s: 2 }]]);
  assert.equal(tierVersion(a, 3), tierVersion(b, 3));
  assert.notEqual(tierVersion(a, 3), tierVersion(new Map<string, Record<string, number>>([['c1', { s: 3 }], ['c2', { b: 1 }]]), 3));
  assert.notEqual(tierVersion(a, 3), tierVersion(a, 4));
});

test('share links carry the version; only our own versions count as stale', () => {
  assert.equal(withVersion('/g/x/units/units', 'abc1234'), '/g/x/units/units?v=abc1234');
  assert.equal(withVersion('/g/x/a?e=1', 'abc1234'), '/g/x/a?e=1&v=abc1234');
  assert.equal(withVersion('/g/x/a', null), '/g/x/a');
  assert.equal(isStale('abc1234', 'zzz9999'), true);
  assert.equal(isStale('abc1234', 'abc1234'), false);
  assert.equal(isStale('2', 'abc1234'), false, '?v=2 is a tester busting the cache, not an old link');
  assert.equal(isStale(null, 'abc1234'), false);
});

test('dates read "Dec 12" and pick the newest', () => {
  assert.equal(shortDate('2026-12-12T23:30:00Z'), 'Dec 12');
  assert.equal(shortDate('2026-12-12T10:00:00Z', true), 'Dec 12, 2026');
  assert.equal(shortDate('nope'), '');
  assert.equal(newest(['2026-12-01T00:00:00Z', null, '2026-12-09T00:00:00Z', undefined]), '2026-12-09T00:00:00Z');
  assert.equal(newest([]), null);
});

test('text is cut by bytes, at a word', () => {
  const long = 'Théodora '.repeat(60);
  const cut = clipBytes(long, 300);
  assert.ok(bytes(cut) <= 300);
  assert.ok(cut.endsWith('…'));
  assert.equal(clipBytes('short', 300), 'short');
  assert.equal(firstSentence('Who is worth it? Rank them.'), 'Who is worth it?');
  assert.equal(firstSentence('No full stop'), 'No full stop');
});

test('a tier list in a line fits its room and always ends with how many lists', () => {
  const rows = [
    { label: 'S', names: ['Eshmel', 'Cai', 'Dietrich', 'Theodora', 'Leda'] },
    { label: 'A', names: Array.from({ length: 30 }, (_, i) => `Unit number ${i}`) },
    { label: 'B', names: [] },
    { label: 'C', names: ['Fabio'] },
  ];
  assert.equal(tierLine(rows.slice(0, 1), 1, 300), 'S: Eshmel, Cai, Dietrich, Theodora, Leda · 1 list so far');
  const line = tierLine(rows, 4, 280);
  assert.ok(bytes(line) <= 280, line);
  assert.ok(line.startsWith('S: Eshmel, Cai, Dietrich, Theodora, Leda · A: Unit number 0'));
  assert.ok(/\+\d+/.test(line));
  assert.ok(line.endsWith('from 4 lists'));
  assert.equal(tierLine([{ label: 'S', names: [] }], 0, 300), 'No lists yet. Add yours.');
});

test('a share path gives its card picture', () => {
  assert.equal(cardImagePath('/g/fortunes-weave/units/unit-tiers?v=abc1234'), '/og/fortunes-weave/units/unit-tiers?v=abc1234');
  assert.equal(cardImagePath('/g/fortunes-weave/items/weapons.iron-sword'), '/og/fortunes-weave/items/weapons.iron-sword');
  assert.equal(cardImagePath('/g/fortunes-weave/units'), null);
  assert.equal(cardImagePath('/g/fortunes-weave/tiers/x/y'), null);
});
