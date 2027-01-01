import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { UserResponse } from '@supabase/supabase-js';
import { askedUser } from './asked-user.ts';

const base = (answers: object[]) => {
  let n = 0;
  return { db: { auth: { getUser: async () => answers[n++] as UserResponse } } as unknown as Parameters<typeof askedUser>[0], asked: () => n };
};

test('who you are is asked once, however many want to know; a failure is asked again', async () => {
  const { db, asked } = base([{ data: { user: null }, error: { status: 500 } }, { data: { user: { id: 'me' } }, error: null }, { data: { user: { id: 'you' } }, error: null }]);
  await askedUser(db);
  const [a, b] = await Promise.all([askedUser(db), askedUser(db)]);
  assert.equal(a.data.user?.id, 'me');
  assert.equal(b, a);
  assert.equal(await askedUser(db), a);
  assert.equal(asked(), 2);
  assert.equal((await askedUser(db, true)).data.user?.id, 'you');
  assert.equal((await askedUser(db)).data.user?.id, 'you');
  assert.equal(asked(), 3);
});
