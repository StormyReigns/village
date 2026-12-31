import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, Page, Route } from '../data/pages/index.ts';
import { allHits, findIn, hitHref, leanPages, searchHint } from './app-search.ts';

// Two routes, by names no real game has.
const A = 'a' as Route, B = 'b' as Route;
const entry = (id: string, name: string, more: Partial<Entry> = {}): Entry => ({ id, name, sections: [], categories: {}, ...more });
const page = (id: string, type: 'collection' | 'guide', entries: Entry[]): Page => ({
  id, title: id, short: id, icon: 'Users', tint: 'berry', blurb: 'About it',
  blocks: [{ id: `${id}-block`, type, title: `The ${id}`, icon: 'Users', intro: 'Hello', entries }],
});
const pages: Page[] = [
  page('people', 'collection', [
    entry('leda', 'Leda', { routes: [B], sections: [{ label: 'Recruit', text: 'Talk to her in the harbor' }], categories: { Group: 'Sailors' } }),
    entry('ledger', 'Ledger', { routes: [A], perRoute: { [A]: [{ label: 'Found', text: 'Under the lighthouse' }] } }),
    entry('secret', 'Ledara', { spoiler: true, description: 'The harbor queen' }),
  ]),
  page('guides', 'guide', [entry('harbor', 'The harbor', { description: 'Where Leda waits' })]),
];
const names = (q: string, route: Route) => findIn(allHits(pages), q, route)?.hits.map((h) => h.e.name);

test('your route comes first, and nothing on another route is left out', () => {
  assert.deepEqual(names('led', A), ['Ledger', 'The harbor', 'Leda']);
  assert.deepEqual(names('led', B), ['Leda', 'The harbor', 'Ledger']);
});

test('one letter is not a search; a spoiler is counted, never shown', () => {
  assert.equal(findIn(allHits(pages), 'l', 'all'), null);
  const found = findIn(allHits(pages), 'ledara', 'all')!;
  assert.equal(found.spoilers, 1);
  assert.ok(!found.hits.concat(found.near).some((h) => h.e.spoiler));
});

test('the light copy finds what the whole one does, with the same words and none of the rest', () => {
  const lean = JSON.parse(JSON.stringify(leanPages(pages))) as Page[];
  for (const q of ['leda', 'harbor', 'sailors', 'lighthouse', 'recruit', 'ledgr', 'nothing like it']) {
    const a = findIn(allHits(pages), q, A)!, b = findIn(allHits(lean), q, A)!;
    const seen = (f: typeof a) => [f.hits, f.near].map((l) => l.map((h) => hitHref('g', h))).concat([[String(f.spoilers)]]);
    assert.deepEqual(seen(b), seen(a), q);
  }
  assert.ok(!JSON.stringify(lean).includes('Hello'));
});

test('the light copy says which are a band’s header cards, so "Use with…" can leave them out', () => {
  const head = pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => ({ ...b, entries: b.entries.map((e, i) => (i ? e : { ...e, header: true })) })) })) as Page[];
  assert.equal(leanPages(head)[0].blocks[0].entries[0].header, true);
});

test('a guide opens on its Page, anything else as a card', () => {
  assert.deepEqual(findIn(allHits(pages), 'the harbor', 'all')!.hits.slice(0, 1).map((h) => hitHref('g', h)), ['/g/g/guides?e=guides-block.harbor']);
  assert.equal(hitHref('g', allHits(pages)[0]), '/g/g/people?e=people-block.leda');
  assert.equal(searchHint(pages), 'Search people, guides…');
  assert.equal(searchHint([]), 'Search the app…');
});

test("a Picture field's address is never something to search", async () => {
  const { entryText } = await import('./app-search.ts');
  const e = { id: 'a', name: 'Brass key', categories: {}, sections: [{ label: 'Map', text: '[picture:x/y.webp]' }, { label: 'Use', text: 'Opens a door' }] } as unknown as Entry;
  const { text } = entryText(e, { type: 'items', fields: [{ key: 'Map', label: 'Map', kind: 'picture' }, { key: 'Use', label: 'Use', kind: 'longtext' }] });
  assert.ok(!text.includes('picture:') && text.includes('Opens a door'));
});
