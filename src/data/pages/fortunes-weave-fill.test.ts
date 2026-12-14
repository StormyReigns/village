import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillItem, symbolsIn, usesIn, whoIn, withKind } from './fortunes-weave-fill.ts';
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
