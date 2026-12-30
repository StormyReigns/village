import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOTHING, queued, unvoted, waitingTotal, waitingWords } from './work-waiting.ts';

test('only what has no vote of yours waits', () => {
  assert.equal(unvoted([{ mine: [] }, { mine: null }, { mine: [{ voter_id: 'me' }] }]), 2);
});

test('a staff list counts each thing once, in this game, that you may act on', () => {
  const rows = [
    { game_id: 'a', about: 'm1', ok: true }, { game_id: 'a', about: 'm1', ok: true }, { game_id: 'a', about: 'm2', ok: false },
    { game_id: 'b', about: 'm3', ok: true }, { game_id: null, about: 'm4', ok: true },
  ];
  assert.equal(queued(rows, 'a', (r) => r.ok, (r) => r.about), 1);
});

test('the number, and what it is made of', () => {
  assert.equal(waitingTotal(NOTHING), 0);
  assert.equal(waitingWords(NOTHING), '');
  assert.equal(waitingTotal({ votes: 3, replies: 1, staff: 2 }), 6);
  assert.equal(waitingWords({ votes: 3, replies: 1, staff: 2 }), '3 to vote on, 1 update of yours with news, 2 for staff');
});
