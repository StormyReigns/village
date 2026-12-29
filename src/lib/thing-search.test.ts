// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryTag, entryThing, findThings, mixThings, pickLabel, thingsOn, type GameThing } from './thing-search.ts';
import { rankNames } from './search.ts';

const thing = (game: string, name: string, more: Partial<GameThing> = {}): GameThing => ({ game, key: `card:${game}-${name}`, name, tag: 'Unit', symbol: 'Users', ...more });
const all = () => true, none = () => false;

test('#Beth: every Beth, the game you are in first, then the others', () => {
  const here = [thing('weave', 'Bethany'), thing('weave', 'Beth'), thing('weave', 'Eshmel')];
  const there = [thing('oot', 'Beth'), thing('valley', 'Beth the Baker'), thing('oot', 'Saria')];
  const rows = mixThings(findThings(here, 'Beth', none), findThings(there, 'Beth', none));
  assert.deepEqual(rows.map((t) => [t.game, t.name]), [['weave', 'Beth'], ['weave', 'Bethany'], ['oot', 'Beth'], ['valley', 'Beth the Baker']]);
});

test('eight rows at most, and the ones shown while waiting stay where they are', () => {
  const mine = Array.from({ length: 12 }, (_, i) => thing('weave', `Sword ${i}`)), others = Array.from({ length: 9 }, (_, i) => thing('oot', `Sword ${i}`));
  const waiting = mixThings(mine, null);
  for (const answer of [others, others.slice(0, 1), []]) {
    const rows = mixThings(mine, answer);
    assert.equal(rows.length, 8);
    assert.deepEqual(rows.slice(0, waiting.length), waiting);
  }
  assert.equal(mixThings(mine, others).filter((t) => t.game === 'oot').length, 3);
  assert.equal(mixThings([], others).length, 8);
});

test('names only: a sentence after a name stops fitting, a typo does not', () => {
  const names = ['Eshmel', 'Song of Time', 'Song of Storms', "Giant's Meat"];
  const find = (q: string) => rankNames(names, q, (n) => n);
  assert.deepEqual(find('esh'), ['Eshmel']);
  assert.deepEqual(find('eshmle'), ['Eshmel']);
  assert.deepEqual(find('song of t'), ['Song of Time']);
  assert.deepEqual(find('song of time is'), []);
  assert.deepEqual(find('eshmel the'), []);
  assert.deepEqual(find('giants'), ["Giant's Meat"]);
  assert.deepEqual(find(''), []);
});

test('a spoiler shows only with spoilers on for its game', () => {
  const things = [thing('weave', 'Druid', { spoiler: true }), thing('weave', 'Druid Staff')];
  assert.deepEqual(findThings(things, 'druid', none).map((t) => t.name), ['Druid Staff']);
  assert.equal(findThings(things, 'druid', all).length, 2);
});

test('an entry is called what its Block calls one', () => {
  const tag = (type: string, title: string, look?: string) => entryTag({ type, title, look } as Parameters<typeof entryTag>[0]);
  assert.equal(tag('characters', 'Units'), 'Unit');
  assert.equal(tag('classes', 'Classes'), 'Class');
  assert.equal(tag('characters', 'Great Fairies'), 'Great Fairy');
  assert.equal(tag('collection', 'Places', 'map'), 'Place');
  assert.equal(tag('collection', 'Dungeons and places', 'map'), 'Location');
  assert.equal(tag('items', 'Weapons and magic'), 'Item');
  assert.equal(tag('characters', 'People'), 'Character');
  assert.equal(tag('guide', 'How to'), 'Guide');
  assert.equal(tag('timeline', 'Story'), 'Story');
});

test("a Page's things: its Blocks and entries, no headings, each with its symbol", () => {
  const block = { id: 'units', type: 'characters', title: 'Units', icon: 'Users', filters: ['Faction'], symbols: { Sun: 'Sun' }, entries: [
    { id: 'a', name: 'Eshmel', categories: { Faction: 'Sun' }, description: '', sections: [], ref: { card: '1', revision: 1 } },
    { id: 'h', name: 'Early', header: true, categories: {}, description: '', sections: [] },
  ] } as unknown as Parameters<typeof thingsOn>[1][number];
  assert.deepEqual(thingsOn('berry', [block]).map((t) => [t.key, t.tag, t.symbol]), [['block:units', 'Block', 'Users'], ['card:1', 'Unit', 'Sun']]);
  assert.equal(entryThing(block, 'berry', { name: 'New', categories: {}, description: '', sections: [] } as never, 'draft:1').symbol, 'Users');
});

test('two things by one name in a message are told apart', () => {
  const picked = [{ label: 'Beth', token: '<#weave:card:1>' }];
  assert.equal(pickLabel('Beth', '<#weave:card:1>', 'Weave', picked), 'Beth');
  assert.equal(pickLabel('Beth', '<#oot:card:2>', 'Ocarina', picked), 'Beth (Ocarina)');
});

test('a walkthrough’s steps are found by section and number, and stay out of the way until one is typed', () => {
  const steps = '[walkthrough]\n## The Gate {aa0100}\nKnock. {aa0101}\n## Water Temple {aa0200}\nLower the water. {aa0201}\nSwim. {aa0202}\nRaise it. {aa0203}';
  const guide = { id: 'tower', name: 'The long tower', sections: [{ label: 'Steps', text: steps }], categories: {}, ref: { card: 'c1', revision: 1 } };
  const things = thingsOn('teal', [{ id: 'howto', title: 'How to', icon: 'BookOpen', type: 'guide', entries: [guide] }] as unknown as Parameters<typeof thingsOn>[1]);
  const find = (q: string) => findThings(things, q, all).map((t) => t.key);
  assert.equal(find('water temple 3')[0], 'card:c1~aa0203');
  assert.equal(find('water temple')[0], 'card:c1~aa0200');
  assert.ok(!find('water temple').includes('card:c1~aa0203'));
  assert.equal(find('long tower')[0], 'card:c1');
});
