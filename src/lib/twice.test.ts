import { test } from 'node:test';
import assert from 'node:assert/strict';
import { twice } from './twice.ts';

const asker = (...answers: { data?: string; error: { code: string } | null }[]) => {
  let n = 0;
  return { ask: async () => answers[n++], times: () => n };
};
const slow = { error: { code: '57014' } }, good = { data: 'yes', error: null };

test('a good answer is asked for once', async () => {
  const a = asker(good);
  assert.equal(await twice(a.ask, 0), good);
  assert.equal(a.times(), 1);
});

test('a failed one is asked for once more, and no more than that', async () => {
  const a = asker(slow, good), b = asker(slow, slow, good);
  assert.equal(await twice(a.ask, 0), good);
  assert.equal(await twice(b.ask, 0), slow);
  assert.equal(b.times(), 2);
});

test("a function that isn't in the database isn't asked for again", async () => {
  const a = asker({ error: { code: 'PGRST202' } }, good);
  assert.equal((await twice(a.ask, 0)).error?.code, 'PGRST202');
  assert.equal(a.times(), 1);
});
