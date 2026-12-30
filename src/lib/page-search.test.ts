import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, Page, Route } from '../data/pages/index.ts';
import { blockScope, findGroups, hitsIn, matchOf } from './page-search.ts';

const A = 'a' as Route, B = 'b' as Route;
const entry = (id: string, name: string, more: Partial<Entry> = {}): Entry => ({ id, name, sections: [], categories: {}, ...more });
// One Page with two Blocks, and a second Page: by names no real game has.
const cast: Page = {
  id: 'cast', title: 'Cast', short: 'Cast', icon: 'Users', tint: 'berry', blurb: '',
  blocks: [
    { id: 'people', type: 'collection', title: 'People', icon: 'Users', intro: '', entries: [
      entry('leda', 'Leda', { routes: [B], sections: [{ label: 'Recruit', text: 'Talk to her in the harbor at night' }], categories: { Group: 'Sailors' } }),
      entry('ledger', 'Ledger', { routes: [A] }),
      entry('queen', 'Ledara', { spoiler: true, description: 'The harbor queen' }),
      entry('band', 'Sailors', { header: true, description: 'A band of the harbor' }),
    ] },
    { id: 'foes', type: 'collection', title: 'Foes', icon: 'Skull', intro: '', fields: [{ key: 'Lair', label: 'Where it lives', kind: 'text' }], entries: [
      entry('kraken', 'Kraken', { sections: [{ label: 'Lair', text: 'Sleeps under the [[harbor wall|card:1]] until woken' }] }),
      entry('gull', 'Gull', { description: 'Steals bread' }),
    ] },
  ],
};
const guides: Page = { id: 'guides', title: 'Guides', short: 'Guides', icon: 'Book', tint: 'sky', blurb: '', blocks: [
  { id: 'how', type: 'guide', title: 'How to', icon: 'Book', intro: '', entries: [entry('h', 'Reach the harbor', { description: 'Go east' })] },
] };
const pages = [cast, guides];
const find = (q: string, scope: Parameters<typeof hitsIn>[1], route: Route | 'all' = 'all', open = false) => findGroups(hitsIn(pages, scope, 'cast'), q, route, open)!;
const shape = (q: string, scope: Parameters<typeof hitsIn>[1]) => find(q, scope).groups.map((g) => `${g.b.title} ${g.count}: ${g.hits.map((h) => h.e.name).join(', ')}`);

test('a word only the second Block has is found from the Page, grouped by Block with counts', () => {
  assert.deepEqual(shape('harbor', 'page'), ['People 1: Leda', 'Foes 1: Kraken']);
  assert.deepEqual(shape('gull', 'page'), ['Foes 1: Gull']);
});

test('one Block narrows it; the whole game widens it', () => {
  assert.deepEqual(shape('harbor', blockScope('foes')), ['Foes 1: Kraken']);
  assert.deepEqual(shape('harbor', 'game'), ['How to 1: Reach the harbor', 'People 1: Leda', 'Foes 1: Kraken']);
});

test('a header card is not an entry; a spoiler is counted, and found only with spoilers showing', () => {
  const shut = find('harbor', 'page');
  assert.equal(shut.total, 2);
  assert.equal(shut.spoilers, 1);
  const open = find('harbor', 'page', 'all', true);
  assert.deepEqual(open.groups[0].hits.map((h) => h.e.name), ['Leda', 'Ledara']);
  assert.equal(open.spoilers, 0);
});

test('every route is searched, yours first', () => {
  assert.deepEqual(find('led', 'page', A).groups[0].hits.map((h) => h.e.name), ['Ledger', 'Leda']);
  assert.deepEqual(find('led', 'page', B).groups[0].hits.map((h) => h.e.name), ['Leda', 'Ledger']);
});

test('nothing found: names like it; too little typed: no search yet', () => {
  assert.deepEqual(find('krakn', 'page').groups.map((g) => g.hits[0].e.name), ['Kraken']); // one letter off still finds it
  assert.deepEqual(find('legder', blockScope('foes')).near.map((h) => h.e.name), []);
  assert.deepEqual(find('lidgar', 'page').near.map((h) => h.e.name), ['Ledger']);
  assert.equal(findGroups(hitsIn(pages, 'page', 'cast'), 'l', 'all'), null);
});

test('the field that matched, with the words around it', () => {
  const [leda] = find('harbor', blockScope('people')).groups[0].hits, [kraken] = find('harb', blockScope('foes')).groups[0].hits;
  assert.deepEqual(matchOf(leda, 'harbor'), { label: 'Recruit', before: '…to her in the ', hit: 'harbor', after: ' at night' });
  // The field's own name as its card says it, a link as plain words, and the whole word lit from half of it.
  assert.deepEqual(matchOf(kraken, 'harb'), { label: 'Where it lives', before: '…under the ', hit: 'harbor', after: ' wall until woken' });
  assert.equal(matchOf(leda, 'leda'), null);
  assert.equal(matchOf(leda, 'sailors')?.label, 'Group');
});
