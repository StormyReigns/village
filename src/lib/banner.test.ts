// Run with: npm test
// The front page's banner (Build 19): the pick stays inside the last burst and the cap, spoilers never show, the
// fallback fills in, and each card shows the part it changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANNER_MAX, MIN_LIVE, cardOf, inWindow, partOf, pickCards, shortWhere, type BannerCard, type BannerRow } from './banner.ts';
import type { Block, EntryContent, Page } from '../data/pages/types.ts';
import type { GameSymbol } from './symbol-library.ts';

const content = (over: Partial<EntryContent> = {}): EntryContent => ({ name: 'Goliath', categories: {}, sections: [], ...over });
const hours = (h: number) => new Date(Date.UTC(2026, 11, 20, 12) - h * 3600_000).toISOString();

test('the window is the 24 hours before the newest publish, not before now', () => {
  // The newest is ten days old: the window still holds what came with it.
  const rows = [hours(240), hours(241), hours(263.5), hours(264.5), hours(300)].map((decidedAt, i) => ({ id: String(i), decidedAt }));
  assert.deepEqual(inWindow(rows).map((r) => r.id), ['0', '1', '2']);
  assert.deepEqual(inWindow([]), []);
});

const card = (i: number, gameId = 'fw', kind: 'picture' | 'words' = 'picture'): BannerCard => ({
  id: `d${i}`, gameId, game: gameId, name: `E${i}`, where: 'Units', href: `/g/${gameId}/units/e${i}`,
  look: { color: '#c23a5c', initials: 'E' },
  part: kind === 'picture' ? { kind: 'picture', label: 'Picture added', image: 'x.webp' } : { kind: 'words', label: 'Key fact', after: 'Lv 5' },
  by: { name: 'Ana' }, seen: 0, decidedAt: hours(i),
});

test('the pick is capped and only uses what it was given', () => {
  const live = Array.from({ length: 20 }, (_, i) => card(i, i % 2 ? 'fw' : 'oot'));
  for (let seed = 0; seed < 5; seed++) {
    let s = seed + 1;
    const random = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const picked = pickCards(live, [card(99, 'zelda')], { random });
    assert.equal(picked.length, BANNER_MAX);
    assert.ok(picked.every((c) => live.includes(c)), 'nothing from the fallback when the burst is full');
    assert.equal(new Set(picked.map((c) => c.href)).size, picked.length, 'each entry once');
  }
  assert.equal(pickCards(live, [], { max: 3 }).length, 3);
});

test('the fallback fills in when nothing is recent, and when the burst is thin or one game', () => {
  const fallback = [card(50, 'fw'), card(51, 'oot'), card(52, 'oot'), card(53, 'fw'), card(54, 'oot'), card(55, 'fw')];
  const none = pickCards([], fallback);
  assert.equal(none.length, fallback.length);
  assert.ok(none.every((c) => c.fallback));
  // One game's burst: the other game's fallback cards join it, and games take turns.
  const oneGame = pickCards([card(1), card(2), card(3), card(4), card(5)], fallback);
  assert.ok(oneGame.some((c) => c.gameId === 'oot'), 'another game shows');
  assert.ok(oneGame.length <= BANNER_MAX);
  assert.notEqual(oneGame[0].gameId, oneGame[1].gameId);
  // A thin burst reaches at least MIN_LIVE.
  assert.ok(pickCards([card(1, 'oot')], fallback).length >= MIN_LIVE);
});

test('visual changes come before plain words', () => {
  const live = [card(1, 'fw', 'words'), card(2, 'oot', 'words'), card(3, 'fw'), card(4, 'oot')];
  const picked = pickCards(live, [], { max: 2 });
  assert.ok(picked.every((c) => c.part.kind === 'picture'));
});

const SYMBOLS: GameSymbol[] = [{ id: 'poison', name: 'Poison', glyph: 'skull', color: 'plum' }, { id: 'fire', name: 'Fire', glyph: 'flame', color: 'berry' }];
const items: Block = {
  id: 'items', type: 'items', title: 'Items', icon: 'package', entries: [],
  fields: [{ key: 'Symbols', label: 'Symbols', kind: 'list', symbols: true }],
} as Block;

test('each card shows the part it changed, pictures first', () => {
  assert.equal(partOf(content(), content({ icon: 'a.webp' }), items)?.kind, 'picture');
  const sym = partOf(content({ sections: [{ label: 'Symbols', text: 'poison' }] }), content({ sections: [{ label: 'Symbols', text: 'poison\nfire' }] }), items, SYMBOLS);
  assert.equal(sym?.kind, 'symbols');
  assert.equal(sym?.kind === 'symbols' && sym.label, 'Symbols added');
  assert.deepEqual(sym?.kind === 'symbols' && sym.after.map((s) => s.id), ['poison', 'fire']);
  const places = { id: 'places', type: 'collection', title: 'Places', icon: 'map', entries: [], map: { picture: 'ocarina-of-time/603c0306-20d6-4c79-a320-e395466bdb38/7b7ee18b-3eb3-4d6f-9736-856934afb22b.webp', w: 1000, h: 800 } } as unknown as Block;
  const pin = partOf(content(), content({ spot: { x: 40, y: 21 } }), places);
  assert.equal(pin?.kind, 'pin');
  assert.equal(pin?.kind === 'pin' && pin.label, 'Pin placed');
  const units = { id: 'units', type: 'characters', title: 'Units', icon: 'users', entries: [], stats: [{ key: 'hp', label: 'HP' }, { key: 'str', label: 'Str' }] } as unknown as Block;
  const stats = partOf(content(), content({ stats: { hp: 40, str: 25 } }), units);
  assert.equal(stats?.kind, 'stats');
  assert.deepEqual(stats?.kind === 'stats' && stats.bars.map((b) => b.after), [40, 25]);
  // A change only to a long write-up shows nothing.
  assert.equal(partOf(content(), content({ description: 'x'.repeat(200) }), items), null);
});

test('spoilers never become cards', () => {
  const block = { ...items, entries: [{ ...content({ icon: 'a.webp' }), id: 'goliath' }] } as Block;
  const spoilerEntry = { ...items, entries: [{ ...content({ icon: 'a.webp' }), id: 'goliath', spoiler: true }] } as Block;
  const page = (b: Block): Page => ({ id: 'items', title: 'Items', short: 'Items', icon: 'package', tint: 'sun', blurb: '', blocks: [b] });
  const row: BannerRow = { id: 'd1', gameId: 'fw', blockKey: 'items', slug: 'goliath', decidedAt: hours(0), by: { name: 'Ana' }, base: content(), result: content({ icon: 'a.webp' }), seen: 2 };
  const game = { id: 'fw', shortTitle: "Fortune's Weave" };
  const opts = { symbolOf: () => undefined, hrefOf: () => '/g/fw/items/goliath' };
  assert.equal(cardOf(row, game, [page(block)], opts)?.part.kind, 'picture');
  assert.equal(cardOf(row, game, [page(spoilerEntry)], opts), null, 'the entry is a spoiler');
  assert.equal(cardOf({ ...row, result: content({ icon: 'a.webp', spoiler: true }) }, game, [page(block)], opts), null, 'what went live is a spoiler');
  assert.equal(cardOf({ ...row, slug: 'gone' }, game, [page(block)], opts), null, 'not in the app any more');
});

test('where an entry is fits on the two lines of the narrow card: a long Page and Block leave the Page out, never half a word', () => {
  assert.equal(shortWhere("Fortune's Weave", 'Units', 'Units'), 'Units');
  assert.equal(shortWhere("Fortune's Weave", 'Story', 'Timeline'), 'Story · Timeline');
  assert.equal(shortWhere("Fortune's Weave", 'World', 'Dungeons and places'), 'Dungeons and places');
  assert.equal(shortWhere('Ocarina of Time', 'Hearts and Skulltulas', 'Collectibles'), 'Collectibles');
  // Nothing fits: the shortest, which the card ends with "…".
  assert.equal(shortWhere("Fortune's Weave", 'Everything about the world', 'A Block with a very long name of its own'), 'Everything about the world');
});
