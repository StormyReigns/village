import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agreeShare, asksForWords, asVisitorSees, guess, helpedWords, NO_VOTES, splitWords, toCount, topicKind } from './forum-votes.ts';

test('a row from the database, and a message with no votes', () => {
  assert.deepEqual(toCount({ message_id: 1, helped: 3, agree: null, disagree: null, votes: 3, mine: 1 }), { helped: 3, agree: null, disagree: null, votes: 3, mine: 1 });
  assert.deepEqual(toCount(undefined), NO_VOTES);
  assert.equal(toCount({ helped: 0, agree: 1, disagree: 4, votes: 5, mine: -1 }).mine, -1);
  assert.equal(topicKind('help'), 'help');
  assert.equal(topicKind('chat'), null);
});

test('the bar shows only once the split is known', () => {
  assert.equal(agreeShare(NO_VOTES), null);
  assert.equal(agreeShare({ ...NO_VOTES, votes: 4 }), null);
  assert.equal(agreeShare({ ...NO_VOTES, agree: 3, disagree: 1, votes: 4 }), 75);
  assert.equal(agreeShare({ ...NO_VOTES, agree: 0, disagree: 2, votes: 2 }), 0);
  assert.equal(splitWords({ ...NO_VOTES, agree: 1200, disagree: 1 }), '1,200 agree · 1 disagree');
  assert.equal(helpedWords(1), 'Helped 1 person');
  assert.equal(helpedWords(4), 'Helped 4 people');
});

test('Visitor view: no vote of yours, and no split you see only because you voted', () => {
  assert.deepEqual(asVisitorSees({ helped: 0, agree: 3, disagree: 1, votes: 4, mine: 1 }), { helped: 0, agree: null, disagree: null, votes: 4, mine: null });
  assert.deepEqual(asVisitorSees({ helped: 0, agree: 3, disagree: 2, votes: 5, mine: -1 }), { helped: 0, agree: 3, disagree: 2, votes: 5, mine: null });
  assert.deepEqual(asVisitorSees({ helped: 2, agree: null, disagree: null, votes: 2, mine: 1 }), { helped: 2, agree: null, disagree: null, votes: 2, mine: null });
});

test('a tap is shown at once: on, off, and changing sides, one vote each', () => {
  const helped = guess(NO_VOTES, 'help', 1);
  assert.deepEqual([helped.helped, helped.mine], [1, 1]);
  assert.deepEqual([guess(helped, 'help', null).helped, guess(helped, 'help', null).mine], [0, null]);
  const seen = { helped: 0, agree: 3, disagree: 2, votes: 5, mine: 1 as const };
  assert.deepEqual(guess(seen, 'opinion', -1), { helped: 0, agree: 2, disagree: 3, votes: 5, mine: -1 });
  // Still hidden: nothing is given away before the database says so.
  assert.deepEqual(guess({ ...NO_VOTES, votes: 2 }, 'opinion', 1), { helped: 0, agree: null, disagree: null, votes: 3, mine: 1 });
});

test('a title that ends in a question asks for words; anything else can be agreed with', () => {
  for (const t of ["Who's the one unit you'd never bench?", 'Whose path did you play first, and would you pick it again?', "You've just pulled the Master Sword. Where do you go first?", 'Which temple? 😱', '"Why?"', 'どこ？']) assert.equal(asksForWords(t), true, t);
  for (const t of ['Compare two entries side by side', 'Why? Because the map says so.', 'Leda is the best archer', '']) assert.equal(asksForWords(t), false, t);
});
