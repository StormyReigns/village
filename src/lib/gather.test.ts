import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gather } from './gather.ts';

test('questions of one moment are asked together, each once, and a big list in parts', async () => {
  const asked: string[][] = [];
  const get = gather(async (keys) => { asked.push(keys); return new Map(keys.filter((k) => k !== 'gone').map((k) => [k, k.toUpperCase()])); }, 3);
  assert.deepEqual(await Promise.all(['a', 'b', 'a', 'gone', 'c'].map(get)), ['A', 'B', 'A', null, 'C']);
  assert.deepEqual(asked, [['a', 'b', 'gone'], ['c']]);
  assert.equal(await get('a'), 'A');
  assert.equal(asked.length, 3);
});

test('one that fails says so to everyone who asked with it, and the next is asked afresh', async () => {
  let fail = true;
  const get = gather(async (keys) => { if (fail) throw new Error('offline'); return new Map(keys.map((k) => [k, 1])); });
  const both = await Promise.allSettled([get('a'), get('b')]);
  assert.deepEqual(both.map((r) => r.status), ['rejected', 'rejected']);
  fail = false;
  assert.equal(await get('a'), 1);
});
