import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calls, note, readUnsent, sent, settle, type Unsent } from './synced.ts';

const list = (s: Set<string>) => [...s].sort();

test('with no record, all that is here is added to what the account has, and what it lacks is sent', () => {
  const r = settle(readUnsent(null, ['a', 'b']), ['b', 'c']);
  assert.deepEqual(list(r.now), ['a', 'b', 'c']);
  assert.deepEqual(r.unsent, { add: ['a'], drop: [] });
});

test('taken away on the phone, it is gone from the laptop that still had it', () => {
  const r = settle({ add: [], drop: [] }, ['b']);
  assert.deepEqual(list(r.now), ['b']);
  assert.deepEqual(r.unsent, { add: [], drop: [] });
});

test('what changed here while the account could not be reached still counts', () => {
  let u: Unsent = { add: [], drop: [] };
  u = note(note(u, 'new', true), 'old', false);
  const r = settle(u, ['old', 'kept', 'elsewhere']);
  assert.deepEqual(list(r.now), ['elsewhere', 'kept', 'new']);
  assert.deepEqual(r.unsent, { add: ['new'], drop: ['old'] });
});

test('taken away while the first answer was on its way: it stays away', () => {
  const r = settle(note(readUnsent(null, ['a']), 'a', false), ['a', 'b']);
  assert.deepEqual(list(r.now), ['b']);
  assert.deepEqual(r.unsent.drop, ['a']);
});

test('changed back before it got there: the later one is still to be sent', () => {
  const going = note({ add: [], drop: [] }, 'a', true);
  const back = note(going, 'a', false);
  assert.deepEqual(sent(back, ['a'], []), { add: [], drop: ['a'] });
  assert.deepEqual(sent(going, ['a'], []), { add: [], drop: [] });
});

test('what goes away is sent first, in calls of its own, so a full account cannot refuse it', () => {
  const u: Unsent = { add: ['a', 'b', 'c'], drop: ['x', 'y', 'z'] };
  assert.deepEqual(calls(u, { add: 2, drop: 2 }), [{ add: [], drop: ['x', 'y'] }, { add: [], drop: ['z'] }, { add: ['a', 'b'], drop: [] }, { add: ['c'], drop: [] }]);
  assert.deepEqual(calls({ add: [], drop: [] }, { add: 2, drop: 2 }), []);
});

test('a mark too long for the account is never sent, and never lost here', () => {
  const long = 'x'.repeat(201), u: Unsent = { add: [long, 'a'], drop: [] };
  const go = calls(u, { add: 500, drop: 40 });
  assert.deepEqual(go, [{ add: ['a'], drop: [] }]);
  const after = sent(u, go[0].add, go[0].drop);
  assert.deepEqual(after.add, [long]);
  // The next answer from the account, which has never heard of it.
  assert.deepEqual(list(settle(after, ['a']).now), ['a', long]);
});

test('a record that is not one is none: nothing here is lost for it', () => {
  for (const x of [null, 1, 'a', {}, { add: ['b'] }, { add: 'a', drop: [] }]) assert.deepEqual(readUnsent(x, ['a']), { add: ['a'], drop: [] });
  assert.deepEqual(readUnsent({ add: ['a', 2], drop: [] }, ['z']), { add: ['a'], drop: [] });
});
