// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildersOf, dropWords, newSince, shelfOf, type BuiltRow } from './just-built.ts';

const row = (slug: string, at: string, more: Partial<BuiltRow> = {}): BuiltRow =>
  ({ id: `${slug}-${at}`, action: 'edit', block_key: 'places', decided_at: at, base_revision_id: 1, card: { slug }, ...more });
const day = (iso: string) => iso.slice(0, 10);
const all = () => true;

test('newest first, each entry once, in batches by day; removals, setups and missing entries left out', () => {
  const drops = shelfOf([
    row('cave', '2026-11-15T10:00:00Z'),
    row('cave', '2026-11-15T09:00:00Z'),
    row('fort', '2026-11-15T11:00:00Z'),
    row('long', '2026-11-14T10:00:00Z', { block_key: 'units', base_revision_id: null }),
    row('old', '2026-11-13T10:00:00Z', { action: 'remove' }),
    row('x', '2026-11-13T10:00:00Z', { action: 'setup', card: null }),
    row('gone', '2026-11-12T10:00:00Z'),
  ], (_, e) => e !== 'gone', day);
  assert.deepEqual(drops.map((d) => [d.day, d.items.map((i) => i.entryId)]), [['2026-11-15', ['fort', 'cave']], ['2026-11-14', ['long']]]);
  assert.equal(drops[1].items[0].fresh, true);
  assert.equal(shelfOf([row('a', '2026-11-15T10:00:00Z'), row('b', '2026-11-15T09:00:00Z')], all, day, 1)[0].items.length, 1);
});

test('a batch in words, by Page', () => {
  const [d] = shelfOf([row('a', '2026-11-15T10:00:00Z'), row('b', '2026-11-15T09:00:00Z'), row('c', '2026-11-15T08:00:00Z', { block_key: 'units', base_revision_id: null })], all, day);
  const pageOf = (b: string) => ({ places: 'World', units: 'Units' } as Record<string, string>)[b];
  assert.equal(dropWords(d.items, pageOf), '2 updated in World · 1 new in Units');
  assert.equal(dropWords([...d.items, { ...d.items[0], blockId: 'items', key: 'i' }], (b) => b), '2 updated in places · 1 new in units and more');
});

test('each entry credits who built it; a batch lists each builder once', () => {
  const [d] = shelfOf([
    row('a', '2026-11-15T10:00:00Z', { author: [{ display_name: 'Stormy', username: 'stormyreigns' }] }),
    row('b', '2026-11-15T09:00:00Z', { author: { display_name: null, username: 'wren' } }),
    row('c', '2026-11-15T08:00:00Z', { author: { display_name: 'Stormy', username: 'stormyreigns' } }),
    row('d', '2026-11-15T07:00:00Z'),
  ], all, day);
  assert.deepEqual(d.items.map((i) => i.by.name), ['Stormy', 'wren', 'Stormy', 'a villager']);
  assert.deepEqual(buildersOf(d.items), [{ name: 'Stormy', username: 'stormyreigns' }, { name: 'wren', username: 'wren' }, { name: 'a villager' }]);
});

test('new since the last look; nothing on a first visit', () => {
  const drops = shelfOf([row('a', '2026-11-15T10:00:00Z'), row('b', '2026-11-14T10:00:00Z')], all, day);
  assert.deepEqual([...newSince(drops, '2026-11-14T12:00:00Z')], ['places.a']);
  assert.equal(newSince(drops, null).size, 0);
});
