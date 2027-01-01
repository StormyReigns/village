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

test("an update is answered for only once it's live: an open one may have changed since the page loaded", async () => {
  const draft = (id: string, status: string) => ({ id, status, cardId: null, blockKey: 'units', title: id, baseRevision: null });
  const has = new PageOffer('fw', pages, Promise.resolve({ drafts: [draft('a', 'open'), draft('b', 'stable'), draft('c', 'removed')], people: [] }));
  assert.equal(await has.shipped('a'), null);
  assert.equal((await has.shipped('b'))?.id, 'b');
  assert.equal(await has.shipped('c'), null);
  assert.equal(await has.shipped('nobody'), null);
});

test('it is for its own game, and for half a minute', () => {
  assert.equal(offer.good('fw', 1000 + OFFER_MS - 1), true);
  assert.equal(offer.good('fw', 1000 + OFFER_MS), false);
  assert.equal(offer.good('oot', 1001), false);
});
