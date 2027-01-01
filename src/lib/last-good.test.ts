import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { lastGood } from './last-good.ts';
import { timed } from './supabase/timed.ts';

const fails = async (): Promise<string[]> => { throw new Error('down'); };

test('a read that fails gives the last answer, and is asked again only after a while', async () => {
  const get = lastGood<string[]>(40);
  let asked = 0;
  const ask = (answer: () => Promise<string[]>) => () => { asked++; return answer(); };
  assert.deepEqual(await get(ask(async () => ['a', 'b'])), { data: ['a', 'b'], old: false });
  assert.deepEqual(await get(ask(fails)), { data: ['a', 'b'], old: true });
  assert.deepEqual(await get(ask(async () => ['c'])), { data: ['a', 'b'], old: true });
  assert.equal(asked, 2);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(await get(ask(async () => ['c'])), { data: ['c'], old: false });
});

test('with nothing read before, a failure is a failure, and the next one is asked at once', async () => {
  const get = lastGood<string[]>();
  await assert.rejects(get(fails), /down/);
  assert.deepEqual(await get(async () => ['a']), { data: ['a'], old: false });
});

test("what isn't a failure is passed on", async () => {
  const get = lastGood<string[]>();
  await get(async () => ['a']);
  await assert.rejects(get(fails, (e) => { throw e; }), /down/);
});

test('a database that never answers is given up on', async () => {
  const silent = createServer(() => {});
  await new Promise<void>((r) => silent.listen(0, '127.0.0.1', r));
  const db = createClient(`http://127.0.0.1:${(silent.address() as AddressInfo).port}`, 'key', { auth: { persistSession: false }, global: { fetch: timed(150) } });
  try {
    const from = performance.now(), { data, error } = await db.from('games').select('*');
    assert.ok(error && !data);
    assert.ok(performance.now() - from < 900, 'asked again after giving up');
  } finally {
    silent.closeAllConnections();
    silent.close();
  }
});
