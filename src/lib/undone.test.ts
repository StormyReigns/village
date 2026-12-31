import { test } from 'node:test';
import assert from 'node:assert/strict';
import { undoneWords } from './undone.ts';

test('undoing a sheet says what happened, and names what it left', () => {
  assert.equal(undoneWords({ back: 12, out: 3, left: 2, already: 1, names: ['Cai', 'Goliath'] }), '12 put back, 3 taken out. 2 left as they are, because they changed since: Cai, Goliath. 1 was already right, or out of the app.');
  assert.equal(undoneWords({ back: 0, out: 1, left: 1 }), '1 taken out. 1 left as it is, because it changed since.');
  assert.equal(undoneWords({ back: 0, out: 0, left: 0, already: 2 }), 'Nothing had to change. 2 were already right, or out of the app.');
  assert.match(undoneWords({ back: 1, out: 0, left: 7, names: [...'ABCDEFG'] }), /A, B, C, D, E and 2 more\./);
});
