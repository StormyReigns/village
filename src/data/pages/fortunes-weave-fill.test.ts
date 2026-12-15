import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillItem, rangeIn, symbolsIn, usesIn, whoIn, withKind, withRange } from './fortunes-weave-fill.ts';
import { ITEM_BLOCKS } from './fortunes-weave.ts';
import { LIBRARY } from '../../lib/symbol-library.ts';
import { STARTER_GAMES } from '../games.ts';
import type { EntryContent } from './types.ts';

test('a source line gets its kind, and the words the kind already says go', () => {
  assert.equal(withKind('Sold at Dagsion Armorer'), 'Shop: Dagsion Armorer');
  assert.equal(withKind('From Simple Weapon Crates'), 'Crate: Simple Weapon Crates');
  assert.equal(withKind('Quality Weapon Crates also drop in skirmishes'), 'Crate: Quality Weapon Crates also drop in skirmishes');
  assert.equal(withKind('Dagsion: trade 6 Thry Fruit with the Vandhal trader'), 'Trade: Dagsion: trade 6 Thry Fruit with the Vandhal trader');
  assert.equal(withKind('Found in Zeet Lake'), 'Found: Zeet Lake');
  assert.equal(withKind("Dropped by Talimun in Leda's path, Chapter 8"), "Drop: Talimun in Leda's path, Chapter 8");
  assert.equal(withKind("Pass Smyrnos' trial in Part 3"), "Quest: Pass Smyrnos' trial in Part 3");
  assert.equal(withKind("Dietrich's own weapon"), "Starts with: Dietrich's own weapon");
  // Already kinded, or unknown: left as it is.
  assert.equal(withKind('Shop: Dagsion Armorer'), 'Shop: Dagsion Armorer');
  assert.equal(withKind("The trial isn't marked on the map"), "The trial isn't marked on the map");
});

test('symbols come from the words, only ids in the game set', () => {
  assert.deepEqual(symbolsIn('Basic wind magic. Effective against flying units. Range 1–2. 10 uses.'), ['wind', 'vs-flying']);
  assert.deepEqual(symbolsIn('Dark magic made for felling cavalry. Very effective against cavalry.'), ['dark', 'vs-cavalry']);
  assert.deepEqual(symbolsIn('Damage from the foe\'s Protection. Long range. Range 3–10. 1 uses.'), ['ranged']);
  assert.deepEqual(symbolsIn('Restores HP to an ally next to you, with a heal power of 10.'), ['heals']);
  assert.deepEqual(symbolsIn('Unlocks the combat art Bloodletting.'), []);
  const set = new Set(STARTER_GAMES.find((g) => g.id === 'fortunes-weave')!.symbols!.map((s) => s.id));
  for (const id of ['fire', 'thunder', 'ice', 'wind', 'dark', 'light', 'vs-cavalry', 'vs-flying', 'vs-armored', 'vs-beasts', 'vs-undead', 'curse', 'poison', 'heals', 'stop', 'silence', 'twice', 'ranged']) {
    assert.ok(set.has(id), `${id} is in Fortune's Weave's set`);
    assert.ok(LIBRARY.some((l) => l.id === id), `${id} is in the library`);
  }
});

test('who can use it, from "Learned by" and "Only ... can use it"', () => {
  assert.deepEqual(whoIn('Learned by Anatolia, Eshmel (D+), Cai.'), ['Anatolia', 'Eshmel: rank D+', 'Cai']);
  assert.deepEqual(whoIn('Only Anatolia and Hong Hua can use it.'), ['Anatolia', 'Hong Hua']);
  assert.equal(whoIn('Only one scroll in the game.'), null);
  assert.equal(usesIn('Range 1–2. 10 uses.'), 10);
  assert.equal(usesIn('1 uses.'), 1);
});

test('filling an item moves, never loses, and is stable when run twice', () => {
  const e: EntryContent = {
    name: 'Wind', categories: { 'Weapon type': 'Black Magic' }, stats: { might: 3 },
    sections: [
      { label: 'Effect', text: 'Basic wind magic. Effective against flying units. Range 1–2. 10 uses.' },
      { label: 'Where to get it', text: 'Learned by Sirocco, Peter (B).\nSold at Dagsion Armorer' },
    ],
  };
  const once = fillItem(e);
  assert.deepEqual(once.sections, [
    { label: 'Effect', text: 'Basic wind magic. Effective against flying units. Range 1–2. 10 uses.' },
    { label: 'Where to get it', text: 'Shop: Dagsion Armorer' },
    { label: 'Who can use it', text: 'Sirocco\nPeter: rank B' },
    { label: 'Symbols', text: 'wind\nvs-flying' },
  ]);
  assert.deepEqual(once.stats, { might: 3, uses: 10 });
  assert.deepEqual(fillItem(once), once);
});

test("a starter spell with little text takes its symbols, uses and learners from the research", () => {
  const fire = fillItem({ name: 'Fire', categories: {}, sections: [], stats: { might: 3 } } as EntryContent, { research: true });
  assert.ok(fire.sections.some((s) => s.label === 'Symbols' && s.text === 'fire'));
  assert.ok(fire.sections.find((s) => s.label === 'Who can use it')!.text.split('\n').includes('Anatolia'));
  assert.equal(fire.stats?.uses, 10);
  // "Only Fabio can use it." in a Note moves into Who can use it.
  const miasma = fillItem({ name: 'Miasma', categories: {}, sections: [{ label: 'Note', text: 'Only Fabio can use it.' }] } as EntryContent, { research: true });
  assert.deepEqual(miasma.sections.find((s) => s.label === 'Who can use it'), { label: 'Who can use it', text: 'Fabio' });
  assert.ok(!miasma.sections.some((s) => s.label === 'Note'));
});

test('Range comes from the words, and close-combat weapons that name none reach 1', () => {
  assert.equal(rangeIn('Range 1–2. Unlocks the combat art Lightning Strike.', 'Sword'), '1–2');
  assert.equal(rangeIn('Very effective against flying units. Range 2.', 'Bow'), '2');
  assert.equal(rangeIn('Long range. Range 3-10. 1 uses.', 'Black Magic'), '3–10');
  assert.equal(rangeIn('', 'Sword'), '1');
  assert.equal(rangeIn('Effective against cavalry.', 'Spear'), '1');
  // Nothing says, and the type has no rule: no guess.
  assert.equal(rangeIn('Raises a wall on the map. 5 uses.', 'Black Magic'), undefined);
  assert.equal(rangeIn('', 'Bow'), undefined);
});

test('every weapon and spell in the starter data gets a Range when its words or type say one, once', () => {
  const wood = { name: 'Wooden Sword', sections: [], categories: { 'Weapon type': 'Sword' } };
  assert.deepEqual(withRange(wood).sections, [{ label: 'Range', text: '1' }]);
  // The research's words count for a starter entry that has none of its own.
  const levin = { name: 'Levin Sword', sections: [], categories: { 'Weapon type': 'Sword' } };
  assert.deepEqual(withRange(levin).sections, [{ label: 'Range', text: '1–2' }]);
  // Already there: left alone, so running it twice changes nothing.
  assert.equal(withRange(withRange(levin)).sections.length, 1);
  const arms = ITEM_BLOCKS['weapons-and-magic']().map((e) => withRange(fillItem(e, { research: true })));
  const ranged = arms.filter((e) => e.sections.some((s) => s.label === 'Range'));
  assert.ok(ranged.length > 100, `only ${ranged.length} got a Range`);
});

test('a forged copy reaches as far as the weapon it was forged from', () => {
  const plus = { name: 'Levin Sword +3', sections: [], categories: { 'Weapon type': 'Sword' } };
  assert.deepEqual(withRange(plus).sections, [{ label: 'Range', text: '1–2' }]);
});
