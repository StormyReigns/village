import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tagSymbols } from './tag-symbols.ts';
import { pagesFromRows } from './app-rows.ts';
import type { FieldDef } from '../data/pages/types.ts';

const worn: FieldDef = { key: 'Type', label: 'Worn on', kind: 'tag', choices: [{ name: 'Head', symbol: 'Crown' }, { name: 'Face' }] };

test("an Items tag's choices give their symbols, over the ones the Block came with", () => {
  assert.deepEqual(tagSymbols({ type: 'items', fields: [worn], symbols: { Head: 'Star', Bow: 'BowArrow' } }), { Head: 'Crown', Bow: 'BowArrow' });
});

test('nothing picked, a tag that is off or holds several, or another type: as it was', () => {
  assert.equal(tagSymbols({ type: 'items', fields: [{ ...worn, choices: [{ name: 'Head' }] }] }), undefined);
  assert.equal(tagSymbols({ type: 'items', fields: [{ ...worn, off: true }] }), undefined);
  assert.equal(tagSymbols({ type: 'items', fields: [{ ...worn, many: true }] }), undefined);
  // A Checklist's are for its counter.
  assert.equal(tagSymbols({ type: 'checklist', fields: [worn] }), undefined);
});

test("the app's Blocks carry them", () => {
  const [page] = pagesFromRows([{ page_key: 'items', title: 'Items' }], [{ page_key: 'items', block_key: 'hats', type: 'items', title: 'Hats', fields: [worn] }], []);
  assert.deepEqual(page.blocks[0].symbols, { Head: 'Crown' });
});
