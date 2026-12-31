import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gather, isId, isNumber } from './gather.ts';

const any = () => true;

test('questions of one moment are asked together, each once, and a big list in parts', async () => {
  const asked: string[][] = [];
  const get = gather(async (keys) => { asked.push(keys); return new Map(keys.filter((k) => k !== 'gone').map((k) => [k, k.toUpperCase()])); }, any, 3);
  assert.deepEqual(await Promise.all(['a', 'b', 'a', 'gone', 'c'].map(get)), ['A', 'B', 'A', null, 'C']);
  assert.deepEqual(asked, [['a', 'b', 'gone'], ['c']]);
  assert.equal(await get('a'), 'A');
  assert.equal(asked.length, 3);
});

test("a link's words that are no id are nothing found, and never asked with the others", async () => {
  const id = '1b2c3d4e-0000-4000-8000-0000000000c1', asked: string[][] = [];
  const get = gather(async (keys) => { asked.push(keys); return new Map(keys.map((k) => [k, k])); });
  assert.deepEqual(await Promise.all([get(id), get('1b2c…'), get(''), get(id.toUpperCase()), get('-'.repeat(36))]), [id, null, null, id, null]);
  assert.deepEqual(asked, [[id]]);
  assert.equal(isId(`${id}~step`), false);
  assert.deepEqual(['800001', '0', '-4', '1.5', 'NaN', String(1e300), '99999999999999999999'].map(isNumber), [true, false, false, false, false, false, false]);
});

test('one that fails says so to everyone who asked with it, and the next is asked afresh', async () => {
  let fail = true;
  const get = gather(async (keys) => { if (fail) throw new Error('offline'); return new Map(keys.map((k) => [k, 1])); }, any);
  const both = await Promise.allSettled([get('a'), get('b')]);
  assert.deepEqual(both.map((r) => r.status), ['rejected', 'rejected']);
  fail = false;
  assert.equal(await get('a'), 1);
});
