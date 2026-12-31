import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyToPublish, splitVotes, waitingVotes, withVote } from './votes.ts';

const v = (countedUps: number, countedDowns: number, moreUps = 0, moreDowns = 0) => ({ ups: countedUps + moreUps, downs: countedDowns + moreDowns, countedUps, countedDowns });

test('a moderator reads the votes that count, and how many don’t yet', () => {
  assert.equal(splitVotes(v(0, 0)), 'no votes yet');
  assert.equal(splitVotes(v(2, 1)), '2 yes · 1 no');
  assert.equal(splitVotes(v(2, 1, 1)), '2 yes · 1 no · 1 more doesn’t count yet');
  assert.equal(splitVotes(v(0, 1, 2, 1), 'up', 'down'), '0 up · 1 down · 3 more don’t count yet');
  assert.equal(splitVotes(v(0, 0, 5)), '5 votes, none count yet');
  assert.equal(splitVotes(v(0, 0, 0, 1)), '1 vote, which doesn’t count yet');
});

test('only votes that count make an update ready', () => {
  assert.equal(readyToPublish(v(0, 0, 50)), false);
  assert.equal(readyToPublish(v(4, 0, 1)), false);
  assert.equal(readyToPublish(v(3, 2)), true);
  assert.equal(readyToPublish(v(2, 3)), false);
});

test('your own vote moves the totals at once', () => {
  assert.deepEqual(withVote(v(1, 0), 0, 1, true), v(2, 0));
  assert.deepEqual(withVote(v(1, 0), 1, -1, true), v(0, 1));
  assert.deepEqual(withVote(v(1, 0), 0, 1, false), v(1, 0, 1));
  assert.deepEqual(withVote(v(1, 0, 1), 1, 0, false), v(1, 0));
});

test('a launch card says what’s waiting, or nothing', () => {
  assert.equal(waitingVotes(3, 3), null);
  assert.match(waitingVotes(4, 3)!, /^1 more vote counts/);
  assert.match(waitingVotes(5, 0)!, /^5 more votes count/);
});
