// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinWords, mergeEntry, partWords } from './merge.ts';
import type { EntryContent } from '../data/pages/types.ts';

const CAI = { name: 'Cai', description: 'A knight.', stats: { hp: 20, str: 6 }, sections: [{ label: 'Recruit', text: 'Chapter 2' }], categories: { Group: 'Fiery Mane' } } as EntryContent;
const edit = (change: Partial<EntryContent>): EntryContent => ({ ...CAI, ...change });

test('two fixes to different parts both land', () => {
  const statsFix = edit({ stats: { hp: 24, str: 6 } });
  const wordsFix = edit({ description: 'A knight of the Fiery Mane.' });
  const { merged, clashes } = mergeEntry(CAI, wordsFix, statsFix);
  assert.deepEqual(clashes, []);
  assert.equal(merged.stats?.hp, 24);
  assert.equal(merged.description, 'A knight of the Fiery Mane.');
  assert.deepEqual(merged.sections, CAI.sections);
});

test('the same stat changed twice clashes; publishing anyway keeps the rest', () => {
  const first = edit({ stats: { hp: 24, str: 6 }, description: 'Knight.' });
  const second = edit({ stats: { hp: 26, str: 6 }, name: 'Cai the Bold' });
  const { merged, clashes } = mergeEntry(CAI, second, first);
  assert.deepEqual(clashes, ['stats:hp']);
  assert.equal(merged.stats?.hp, 26);
  assert.equal(merged.name, 'Cai the Bold');
  assert.equal(merged.description, 'Knight.');
});

test('the same change made twice, or blank vs missing, is not a clash', () => {
  assert.deepEqual(mergeEntry(CAI, edit({ stats: { hp: 24, str: 6 } }), edit({ stats: { hp: 24, str: 6 } })).clashes, []);
  assert.deepEqual(mergeEntry(CAI, edit({ spoiler: false, sections: [...CAI.sections, { label: 'Tips', text: ' ' }] }), edit({ name: 'Sir Cai' })).merged.name, 'Sir Cai');
});

test('sections merge by label, keeping the app\'s order', () => {
  const cur = edit({ sections: [{ label: 'Recruit', text: 'Chapter 3' }] });
  const mine = edit({ sections: [...CAI.sections, { label: 'Tips', text: 'Keep him safe' }] });
  assert.deepEqual(mergeEntry(CAI, mine, cur).merged.sections, [{ label: 'Recruit', text: 'Chapter 3' }, { label: 'Tips', text: 'Keep him safe' }]);
});

test('a list is one part: two changes to routes clash', () => {
  const base = edit({ routes: ['theodora'] as EntryContent['routes'] });
  const a = { ...base, routes: ['theodora', 'ardin'] } as EntryContent;
  const b = { ...base, routes: ['theodora', 'yahna'] } as EntryContent;
  assert.deepEqual(mergeEntry(base, b, a).clashes, ['routes']);
});

test('clashes in words', () => {
  assert.deepEqual(partWords(['name', 'stats:hp', 'stats:str']), ['Name', 'Stats']);
  assert.deepEqual(partWords(['sections:recruit'], (k) => (k === 'recruit' ? 'How to recruit' : k)), ['How to recruit']);
  assert.equal(joinWords(['Stats']), 'Stats');
  assert.equal(joinWords(['Name', 'Pin', 'Stats']), 'Name, Pin and Stats');
});
