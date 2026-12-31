import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, calls, note, readUnsent, sent, settle, type Unsent } from './synced.ts';

const list = (s: Set<string>) => [...s].sort();

test('the first sign-in here adds the two together, and sends what the account lacks', () => {
  const r = settle(['a', 'b'], begin(null, 'me'), ['b', 'c']);
  assert.deepEqual(list(r.now), ['a', 'b', 'c']);
  assert.deepEqual(r.unsent, { who: 'me', add: ['a'], drop: [] });
});

test('taken away on the phone, it is gone from the laptop that still had it', () => {
  const r = settle(['a', 'b'], { who: 'me', add: [], drop: [] }, ['b']);
  assert.deepEqual(list(r.now), ['b']);
  assert.deepEqual(r.unsent, { who: 'me', add: [], drop: [] });
});

test('what changed here while the account could not be reached still counts', () => {
  let u: Unsent | null = { who: 'me', add: [], drop: [] };
  u = note(note(u, 'new', true), 'old', false);
  const r = settle(['new', 'kept'], u!, ['old', 'kept', 'elsewhere']);
  assert.deepEqual(list(r.now), ['elsewhere', 'kept', 'new']);
  assert.deepEqual(r.unsent, { who: 'me', add: ['new'], drop: ['old'] });
});

test('taken away while the first answer was on its way: it stays away', () => {
  const r = settle([], note(begin(null, 'me'), 'a', false)!, ['a', 'b']);
  assert.deepEqual(list(r.now), ['b']);
  assert.deepEqual(r.unsent.drop, ['a']);
});

test('someone else signs in: a fresh start; the same one goes on', () => {
  const u: Unsent = { who: 'me', add: ['x'], drop: ['y'] };
  assert.equal(begin(u, 'me'), u);
  assert.deepEqual(begin(u, 'them'), { who: 'them', first: true, add: [], drop: [] });
});

test('never signed in: nothing is kept to send', () => assert.equal(note(null, 'a', true), null));

test('changed back before it got there: the later one is still to be sent', () => {
  const going = note({ who: 'me', add: [], drop: [] }, 'a', true)!;
  const back = note(going, 'a', false)!;
  assert.deepEqual(sent(back, ['a'], []), { who: 'me', add: [], drop: ['a'] });
  assert.deepEqual(sent(going, ['a'], []), { who: 'me', add: [], drop: [] });
});

test('what goes away is sent first, in calls of its own, so a full account cannot refuse it', () => {
  const u: Unsent = { who: 'me', add: ['a', 'b', 'c'], drop: ['x', 'y', 'z'] };
  assert.deepEqual(calls(u, { add: 2, drop: 2 }), [{ add: [], drop: ['x', 'y'] }, { add: [], drop: ['z'] }, { add: ['a', 'b'], drop: [] }, { add: ['c'], drop: [] }]);
  assert.deepEqual(calls({ who: 'me', add: [], drop: [] }, { add: 2, drop: 2 }), []);
});

test('a mark too long for the account is never sent, and never lost here', () => {
  const long = 'x'.repeat(201), u: Unsent = { who: 'me', add: [long, 'a'], drop: [] };
  const go = calls(u, { add: 500, drop: 40 });
  assert.deepEqual(go, [{ add: ['a'], drop: [] }]);
  const after = sent(u, go[0].add, go[0].drop);
  assert.deepEqual(after.add, [long]);
  // The next answer from the account, which has never heard of it.
  assert.deepEqual(list(settle([long, 'a'], after, ['a']).now), ['a', long]);
});

test('a record that is not one is none', () => {
  for (const x of [null, 1, 'a', {}, { who: '' }, { who: 3, add: [] }]) assert.equal(readUnsent(x), null);
  assert.deepEqual(readUnsent({ who: 'me', first: true, add: ['a', 2], drop: 'x' }), { who: 'me', first: true, add: ['a'], drop: [] });
});
