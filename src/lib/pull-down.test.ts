import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closes, PULL, pulls } from './pull-down.ts';

test('a pull is downward, and settled only once the finger has gone somewhere', () => {
  assert.equal(pulls(0, PULL.slopPx - 1), null);
  assert.equal(pulls(0, 20), true);
  assert.equal(pulls(4, 20), true);
  assert.equal(pulls(0, -20), false, 'up is the words scrolling');
  assert.equal(pulls(20, 6), false, 'sideways is something else');
});

test('it closes when let go far enough down, or sooner on a flick', () => {
  assert.equal(closes(PULL.minPx, 2000), true);
  assert.equal(closes(PULL.minPx - 1, 2000), false);
  assert.equal(closes(PULL.flickPx, PULL.flickPx / PULL.flickSpeed), true);
  assert.equal(closes(PULL.flickPx - 1, 10), false);
});
