import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from '../data/pages/types.ts';
import { OFFER_MS, PageOffer } from './page-offer.ts';

const entry = (id: string, revision: number) => ({ id, name: id, ref: { card: `c-${id}`, revision } });
const pages = [{ id: 'units', title: 'Units', blocks: [{ id: 'units', type: 'characters', title: 'Units', entries: [entry('eshmel', 7), entry('maud', 9)] }] }] as unknown as Page[];
const offer = new PageOffer('fw', pages, Promise.resolve({ drafts: [], people: [] }), 1000);

test('an entry the page has is given as one read on its own: its Block holds only it, its Page none', () => {
  const e = offer.entry('card:c-eshmel')!;
  assert.equal(e.entry.name, 'eshmel');
  assert.deepEqual(e.block.entries.map((x) => x.id), ['eshmel']);
  assert.deepEqual(e.page.blocks.map((b) => b.entries), [[]]);
  assert.deepEqual(offer.block('units')!.block.entries, []);
  assert.equal(offer.entry('card:nobody'), null);
  assert.equal(offer.block('nothing'), null);
});

test("news about an entry isn't answered from a page made before it", () => {
  assert.equal(offer.entry('card:c-eshmel', 7), null);
  assert.equal(offer.entry('card:c-eshmel', 6)?.entry.id, 'eshmel');
  assert.equal(offer.entry('card:c-eshmel', null)?.entry.id, 'eshmel');
});

test('it is for its own game, and for half a minute', () => {
  assert.equal(offer.good('fw', 1000 + OFFER_MS - 1), true);
  assert.equal(offer.good('fw', 1000 + OFFER_MS), false);
  assert.equal(offer.good('oot', 1001), false);
});
