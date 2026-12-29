// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftTarget, lineTarget } from './chat-target.ts';
import { isGameApp, spotLabel } from './back-spot.ts';

const G = 'fortunes-weave';
const cards: Record<string, { page: string; block: string; slug: string }> = { c1: { page: 'units', block: 'units', slug: 'eshmel' } };
const blocks: Record<string, { page: string; block: string }> = { items: { page: 'items', block: 'items' } };
const findCard = (c: string) => cards[c] ?? null;
const findBlock = (b: string) => blocks[b] ?? null;

test('a published entry opens in the app, wherever its Draft is', () => {
  assert.deepEqual(lineTarget(G, { type: 'published', draft: 'd1' }, 'card:g1', (c) => (c === 'g1' ? { page: 'guides', block: 'how-to', slug: 'fishing', type: 'guide' } : null), findBlock), { href: '/g/fortunes-weave/guides?e=how-to.fishing' });
  assert.deepEqual(lineTarget(G, { type: 'published', draft: 'd1' }, 'card:c1', findCard, findBlock), { href: '/g/fortunes-weave/units?e=units.eshmel' });
});

test('an entry no longer in the app opens its Draft, marked removed', () => {
  assert.deepEqual(lineTarget(G, { type: 'published', draft: 'd2' }, 'card:gone', findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d2', removed: true });
  assert.deepEqual(lineTarget(G, { type: 'published', draft: 'd3', removed: true }, 'card:c1', findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d3', removed: true });
});

test('a batch opens its Block; a setup its Block, or its Draft if the Block is gone', () => {
  assert.deepEqual(lineTarget(G, { type: 'batch_published', draft: '' }, 'block:items', findCard, findBlock), { href: '/g/fortunes-weave/items#items' });
  assert.deepEqual(lineTarget(G, { type: 'published', draft: 'd4' }, 'block:old', findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d4' });
});

test('a Draft the Workshop hasn\'t loaded is looked up by its id, then opens what it made', () => {
  assert.equal(lineTarget(G, { type: 'published', draft: 'd5' }, 'draft:d5', findCard, findBlock), 'lookup');
  assert.deepEqual(draftTarget(G, 'd5', { cardId: 'c1', action: 'edit', blockKey: 'units' }, findCard, findBlock), { href: '/g/fortunes-weave/units?e=units.eshmel' });
  assert.deepEqual(draftTarget(G, 'd5', { cardId: 'gone', action: 'edit', blockKey: 'units' }, findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d5', removed: true });
  assert.deepEqual(draftTarget(G, 'd6', { cardId: null, action: 'add_block', blockKey: 'items' }, findCard, findBlock), { href: '/g/fortunes-weave/items#items' });
  assert.deepEqual(draftTarget(G, 'd7', { cardId: null, action: 'game', blockKey: '@game' }, findCard, findBlock), { href: '/g/fortunes-weave' });
  assert.deepEqual(draftTarget(G, 'd8', null, findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d8' });
});

test('the back pill: which pages keep a spot, and what the pill calls it', () => {
  assert.equal(isGameApp('/g/fortunes-weave'), true);
  assert.equal(isGameApp('/g/fortunes-weave/items'), true);
  assert.equal(isGameApp('/g/fortunes-weave/workshop'), false);
  assert.equal(isGameApp('/u/stormyreigns'), false);
  assert.equal(spotLabel("Gladiator · Fortune's Weave · Village"), 'Gladiator');
  assert.equal(spotLabel("Fortune's Weave · Village"), "Fortune's Weave");
  assert.equal(spotLabel(''), 'the game');
});

test("a waiting update's line opens its ghost in the app; a withdrawn one its Draft in the Workshop", () => {
  assert.equal(lineTarget(G, { type: 'replaced', draft: 'd5' }, 'card:c1', findCard, findBlock), 'lookup');
  assert.deepEqual(draftTarget(G, 'd5', { cardId: 'c1', action: 'edit', blockKey: 'units', status: 'open' }, findCard, findBlock), { href: '/g/fortunes-weave/units?e=units.eshmel&ghost=d5' });
  assert.deepEqual(draftTarget(G, 'd5', { cardId: 'c1', action: 'edit', blockKey: 'units', status: 'declined' }, findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d5' });
  assert.deepEqual(draftTarget(G, 'd5', { cardId: 'c1', action: 'edit', blockKey: 'units', status: 'stable' }, findCard, findBlock), { href: '/g/fortunes-weave/units?e=units.eshmel' });
  assert.deepEqual(lineTarget(G, { type: 'withdrawn', draft: 'd6' }, 'card:c1', findCard, findBlock), { href: '/g/fortunes-weave/workshop?draft=d6' });
  // A timeline row has no ghost yet: the Workshop.
  const timeline = (c: string) => (c === 't1' ? { page: 'story', block: 'story', slug: 'ch1', type: 'timeline' } : null);
  assert.deepEqual(draftTarget(G, 'd7', { cardId: 't1', action: 'edit', blockKey: 'story', status: 'open' }, timeline, findBlock), { href: '/g/fortunes-weave/workshop?draft=d7' });
});
