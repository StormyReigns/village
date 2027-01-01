import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Page } from '../data/pages/types.ts';
import { entriesIn, entriesPath, outlinePages, withEntries } from './whole-game.ts';

const entry = (id: string) => ({ id, name: id, icon: '', sections: [], categories: {} });
const pages = [
  { id: 'items', title: 'Items', short: 'Items', icon: 'x', tint: 'leaf', blurb: '', blocks: [{ id: 'food', type: 'items', title: 'Food', icon: 'x', filters: ['Kind'], entries: [entry('soup'), entry('stew')] }, { id: 'tools', type: 'items', title: 'Tools', icon: 'x', entries: [] }] },
] as unknown as Page[];

test('a game comes apart into an outline and its entries, and goes back together', () => {
  const outline = outlinePages(pages), entries = entriesIn(pages);
  assert.equal(outline[0].blocks.every((b) => b.entries.length === 0), true);
  assert.deepEqual(outline[0].blocks[0].filters, ['Kind']);
  assert.deepEqual(Object.keys(entries), ['food']);
  assert.deepEqual(withEntries(outline, JSON.parse(JSON.stringify(entries))), pages);
});

test('a Block the entries are older than has none until they come', () => {
  const grown = outlinePages([{ ...pages[0], blocks: [...pages[0].blocks, { ...pages[0].blocks[0], id: 'new' }] }]);
  assert.deepEqual(withEntries(grown, entriesIn(pages))[0].blocks.map((b) => b.entries.length), [2, 0, 0]);
});

test('the version is part of the address', () => assert.equal(entriesPath('a-game', 'ab12'), '/api/entries/a-game?v=ab12'));

// Saved with each of these, the entries were most of what Vercel stored, and one changed entry wrote them all again (docs/database-use.md).
test('the home, the forum and the Workshop never send the game’s entries with the page', () => {
  for (const at of ['(app)/page.tsx', '(forum)/forum/page.tsx', 'workshop/page.tsx']) {
    const src = readFileSync(`src/app/g/[game]/${at}`, 'utf8');
    assert.match(src, /outlineOf\(/, at);
    assert.doesNotMatch(src, /pages=\{/, at);
  }
});

test('no Page carries the whole game’s names: one renamed entry would save every Page again (docs/database-use.md)', () => {
  for (const at of ['[page]/page.tsx', '[page]/[item]/page.tsx']) assert.doesNotMatch(readFileSync(`src/app/g/[game]/(app)/${at}`, 'utf8'), /entryLinks/, at);
});
