import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftState } from './draft-states.ts';

test('players see three Draft states', () => {
  assert.equal(draftState('open'), 'Waiting for votes');
  assert.equal(draftState('approved'), 'Waiting for votes');
  assert.equal(draftState('preview'), 'In the app');
  assert.equal(draftState('stable'), 'In the app');
  assert.equal(draftState('declined'), 'Not added');
  assert.equal(draftState('something-new'), 'Waiting for votes');
});
