import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opener, pack, unpack } from './pack.ts';

test('what is packed comes back the same, letters of every kind included', () => {
  const pages = [{ id: 'units', title: 'Pokémon “Units” 🌱', blocks: [{ id: 'a', byRoute: false, entries: [{ id: 'x', position: 1.5, note: null }] }] }];
  assert.deepEqual(unpack(pack(pages)), pages);
  assert.deepEqual(unpack(pack([])), []);
});

test('a key with nothing in it comes back as no key', () => {
  assert.deepEqual(unpack(pack({ a: 1, b: undefined })), { a: 1 });
});

test('a big game packs to well under the 2 MB one kept answer may be', () => {
  const entries = Array.from({ length: 3000 }, (_, i) => ({ id: `entry-${i}`, name: `Entry ${i}`, description: `Found near place ${i % 97} by player ${i * 7919 % 1009}.` }));
  assert.ok(pack(entries).length < JSON.stringify(entries).length / 5);
});

test('what is packed is plain letters, so a cache that keeps text gives it back whole (raw bytes broke the live search, 2026-12-27)', () => {
  assert.match(pack([{ name: 'Pokémon “Units” 🌱' }]), /^[A-Za-z0-9+/]+=*$/);
});

test('the same packed copy is opened once, a new one afresh, each name apart', () => {
  const open = opener<{ n: number }>();
  const first = open('a', pack({ n: 1 }));
  assert.equal(open('a', pack({ n: 1 })), first);
  assert.deepEqual(open('b', pack({ n: 3 })), { n: 3 });
  assert.deepEqual(open('a', pack({ n: 2 })), { n: 2 });
  assert.equal(first.n, 1);
});
