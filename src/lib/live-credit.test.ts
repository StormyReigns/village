import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NONE, addUp, buildersOf, builtByCount, builtByOf, builtWords, entryCreditParts, entryCreditWords, foundingLeft, rankBuilders, rowWords,
  unpackEntry, weekTop, weekWords, type LiveBuilder,
} from './live-credit.ts';

const b = (name: string, c: Partial<LiveBuilder> = {}): LiveBuilder => ({ ...NONE, id: name.toLowerCase(), name, ...c });

test('the entry line: "Added by Alex · fixed by Sam and 2 others"', () => {
  const p = (...n: string[]) => n.map((name) => ({ name }));
  assert.equal(entryCreditWords({ name: 'Alex' }, p('Sam', 'Kai', 'Lu')), 'Added by Alex · fixed by Sam and 2 others');
  assert.equal(entryCreditWords({ name: 'Alex' }, p('Sam', 'Kai')), 'Added by Alex · fixed by Sam and Kai'); // never "and 1 other"
  assert.equal(entryCreditWords({ name: 'Alex' }, []), 'Added by Alex');
  assert.equal(entryCreditWords(null, p('Sam')), 'Fixed by Sam'); // starter content: no one added it
  assert.equal(entryCreditWords(null, []), ''); // no builder data: no line
  assert.equal(entryCreditParts(null, []), null);
  assert.deepEqual(entryCreditParts({ name: 'A' }, p('B', 'C', 'D', 'E'))?.others.map((x) => x.name), ['C', 'D', 'E']);
});

test('credit from others counts most; moderators are ranked like everyone', () => {
  const got = rankBuilders([
    b('Lots', { fixes: 5 }),
    b('Voted', { fixes: 2, confirmed: 2 }), // 2 + 2×2 = 6
    b('Mod', { fixes: 5, moderator: true }),
    b('Answer', { entries: 1, answers: 1 }), // 1 + 2 = 3
    b('Helped', { helpful: 2 }), // 2×2 = 4
  ]);
  assert.deepEqual(got.map((x) => x.name), ['Voted', 'Lots', 'Mod', 'Helped', 'Answer']);
  // Credited for helping, but "Built by 12 builders" counts only those who built.
  assert.deepEqual(buildersOf(got).map((x) => x.name), ['Voted', 'Lots', 'Mod', 'Answer']);
});

test('the profile headline hides zero lines', () => {
  assert.equal(builtWords({ entries: 12, fixes: 34 }), '12 entries live · 34 fixes live');
  assert.equal(builtWords({ entries: 1, fixes: 0 }), '1 entry live');
  assert.equal(builtWords({ entries: 0, fixes: 1 }), '1 fix live');
  assert.equal(builtWords({ entries: 0, fixes: 0 }), '');
  assert.equal(builtWords({ entries: 1200, fixes: 0 }), '1,200 entries live');
  assert.equal(rowWords({ ...NONE, fixes: 3, confirmed: 2, answers: 1 }), '3 fixes live · 2 confirmed by others · 1 answer became an entry');
  assert.equal(rowWords({ ...NONE, confirmed: 1 }), '1 confirmed by others');
  assert.equal(rowWords({ ...NONE, helpful: 1 }), '1 helpful answer');
  assert.equal(rowWords({ ...NONE, fixes: 1, helpful: 2 }), '1 fix live · 2 helpful answers');
});

test('counts add up across games', () => {
  assert.deepEqual(addUp([{ ...NONE, entries: 361, fixes: 4, week: 10 }, { ...NONE, fixes: 170, week: 2 }]), { entries: 361, fixes: 174, confirmed: 0, answers: 0, helpful: 0, week: 12 });
  assert.deepEqual(addUp([]), NONE);
});

test('the footer, this week and Founding spots in words', () => {
  assert.equal(builtByCount(1), 'Built by 1 builder');
  assert.equal(builtByCount(12), 'Built by 12 builders');
  assert.equal(weekWords(1), '1 change live this week');
  assert.equal(foundingLeft({ taken: 0, of: 100 }), 'Founding Builder spots left: 100 of 100');
  assert.equal(foundingLeft({ taken: 12, of: 100 }), 'Founding Builder spots left: 88 of 100');
  assert.equal(foundingLeft({ taken: 100, of: 100 }), null);
  assert.equal(foundingLeft(null), null);
});

test('entry credit is packed once per person, and unpacked per entry', () => {
  const packed = { people: { a: { id: 'a', name: 'Ana' }, b: { id: 'b', name: 'Ben' } }, entries: { c1: ['a', ['b']] as [string, string[]], c2: [null, ['b']] as [null, string[]] } };
  assert.deepEqual(unpackEntry(packed, 'c1'), { added: { id: 'a', name: 'Ana' }, fixed: [{ id: 'b', name: 'Ben' }] });
  assert.deepEqual(unpackEntry(packed, 'c2'), { added: null, fixed: [{ id: 'b', name: 'Ben' }] });
  assert.equal(unpackEntry(packed, 'nope'), null);
  assert.equal(unpackEntry(null, 'c1'), null);
  // A Block: whoever is on the most of its entries first.
  assert.deepEqual(builtByOf(packed, ['c1', 'c2']).map((p) => p.name), ['Ben', 'Ana']);
});

test('this week across games: each person once, added up', () => {
  const got = weekTop([[b('Ana', { week: 2 }), b('Ben', { week: 0 })], [b('Ana', { week: 3 }), b('Cai', { week: 4 })]]);
  assert.deepEqual(got.map((x) => [x.name, x.week, x.games]), [['Ana', 5, 2], ['Cai', 4, 1]]);
});

test('what each builder built: added first, then fixed, each once, cards no longer in the app skipped', async () => {
  const { builtEntries } = await import('./live-credit.ts');
  const packed = {
    people: {},
    entries: { a: ['sam', ['kai']], b: ['sam', []], c: [null, ['sam', 'sam']], d: ['kai', ['sam']], gone: ['sam', []] },
  } as const;
  const names = new Map([['a', 'Lyn'], ['b', 'Hector'], ['c', 'Eliwood'], ['d', 'Ninian']]);
  const out = builtEntries(packed as never, names, 3);
  assert.deepEqual(out.get('sam'), { items: ['Lyn', 'Hector', 'Eliwood'], more: 1 });
  assert.deepEqual(out.get('kai'), { items: ['Ninian', 'Lyn'], more: 0 });
  assert.equal(builtEntries(null, names).size, 0);
});
