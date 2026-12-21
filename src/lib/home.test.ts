// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryCount, gemLines, gemPeeksOf, pageLinksOf, peeksOf } from './home.ts';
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

test('a gem says what it is and what is live in it', () => {
  const g = { platform: 'Nintendo Switch 2', genre: 'Tactics RPG' };
  assert.deepEqual(gemLines(g, { entries: 372, waiting: 3 }), ['Switch 2 · Tactics RPG', '372 entries · 3 updates waiting']);
  assert.deepEqual(gemLines(g, { entries: 1, waiting: 1 }), ['Switch 2 · Tactics RPG', '1 entry · 1 update waiting']);
  assert.deepEqual(gemLines({ platform: 'PlayStation 5', genre: 'Action RPG' }, { entries: 1200, waiting: 0 }), ['PlayStation 5 · Action RPG', '1,200 entries']);
  assert.deepEqual(gemLines({ platform: 'PC', genre: '' }, { entries: 0, waiting: 2 }), ['PC', 'Being built · 2 updates waiting']);
  assert.equal(entryCount(pages), 8);
});

test('a gem shows pictures from every Block, one Page at a time, and nothing but pictures', () => {
  const pictured = [
    page('units', 'berry', [block('units', 'characters', [entry('ann', { icon: 'https://x/a.png' }), entry('bo', { icon: 'https://x/b.png' })])]),
    page('items', 'sun', [block('items', 'items', [entry('sword')]), block('magic', 'items', [entry('fire', { icon: 'https://x/f.png' })])]),
  ];
  assert.deepEqual(gemPeeksOf(game, pictured, none).map((p) => p.name), ['Ann', 'Fire', 'Bo']);
  // Only one picture in the app: just that one, never a piece with initials.
  assert.deepEqual(gemPeeksOf(game, pages, none, 4).map((p) => p.name), ['Bo']);
  assert.deepEqual(gemPeeksOf(game, [], none), []);
});
