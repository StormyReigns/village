// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gemPeeksOf, pageLinksOf, peeksOf, showcaseOf } from './home.ts';
import type { Block, Entry, Page } from '../data/pages/types.ts';

const entry = (id: string, more: Partial<Entry> = {}): Entry => ({ id, name: id[0].toUpperCase() + id.slice(1), sections: [], categories: {}, ...more });
const block = (id: string, type: Block['type'], entries: Entry[], more: Partial<Block> = {}): Block => ({ id, type, title: id, icon: 'Users', entries, ...more });
const page = (id: string, tint: Page['tint'], blocks: Block[]): Page => ({ id, title: id, short: id, icon: 'Users', tint, blurb: '', blocks });
const none = () => undefined;
const game = { id: 'g', shortTitle: 'Game', shade: undefined };

const pages = [
  page('units', 'berry', [
    block('units', 'characters', [entry('ann'), entry('bo', { icon: 'https://x/bo.png' }), entry('secret', { spoiler: true })]),
    block('tiers', 'tierlist', [], { tierSetup: { ranks: 'units', tiers: [] } }),
  ]),
  page('items', 'sun', [
    block('items', 'items', [entry('band', { header: true }), entry('sword'), entry('shield'), entry('bow')]),
    block('magic', 'items', [entry('fire'), entry('wind')]),
  ]),
  page('guides', 'leaf', [block('how-to', 'guide', [entry('recruiting')])]),
];

test('the glance takes one entry from each Page in turn, pictures first, no spoilers or band headers', () => {
  const peeks = peeksOf(game, pages, none, 5);
  assert.deepEqual(peeks.map((p) => p.name), ['Bo', 'Sword', 'Recruiting', 'Ann', 'Shield']);
  assert.equal(peeks[0].image, 'https://x/bo.png');
  assert.equal(peeks[0].href, '/g/g/units/bo');
  assert.equal(peeks[1].initials, 'S');
});

test('Page links count only what a visitor sees', () => {
  assert.deepEqual(pageLinksOf(game, pages).map((p) => [p.id, p.count]), [['units', 2], ['items', 5], ['guides', 1]]);
});

test('a Block card shows its Page with the same count and link as the game card', () => {
  const items = showcaseOf([{ game, pages }], none).find((c) => c.type === 'items')!;
  const link = pageLinksOf(game, pages).find((p) => p.id === 'items')!;
  assert.equal(items.count, link.count);
  assert.equal(items.href, link.href);
  assert.equal(items.where, 'items');
});

test('one card per kind of Block a game has; a Tier list shows what it ranks but no count of its own', () => {
  const cards = showcaseOf([{ game, pages }], none);
  assert.deepEqual(cards.map((c) => c.type), ['characters', 'items', 'guide', 'tierlist']);
  const tiers = cards.find((c) => c.type === 'tierlist')!;
  assert.equal(tiers.count, 0);
  assert.deepEqual(tiers.pieces.map((p) => p.name), ['Bo', 'Ann']);
  assert.equal(tiers.href, '/g/g/units/tiers');
});

test('a gem shows pictures from every Block, one Page at a time, and fills up from the glance when there are few', () => {
  const pictured = [
    page('units', 'berry', [block('units', 'characters', [entry('ann', { icon: 'https://x/a.png' }), entry('bo', { icon: 'https://x/b.png' })])]),
    page('items', 'sun', [block('items', 'items', [entry('sword')]), block('magic', 'items', [entry('fire', { icon: 'https://x/f.png' })])]),
  ];
  assert.deepEqual(gemPeeksOf(game, pictured, none).map((p) => p.name), ['Ann', 'Fire', 'Bo']);
  // Only one picture in the app: the rest are its pieces with initials, no repeats.
  assert.deepEqual(gemPeeksOf(game, pages, none, 4).map((p) => p.name), ['Bo', 'Sword', 'Recruiting', 'Ann']);
});
