// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemKind } from './item-kinds.ts';

test('an item\'s glyph comes from its name first, then its Type', () => {
  assert.equal(itemKind('Kokiri Sword', 'Equipment'), 'weapon');
  assert.equal(itemKind('Hylian Shield', 'Equipment'), 'armor');
  assert.equal(itemKind('Goron Tunic', 'Equipment'), 'armor');
  assert.equal(itemKind('Megaton Hammer', 'Item'), 'weapon');
  assert.equal(itemKind('Lens of Truth', 'Item'), 'tool');
  assert.equal(itemKind("Din's Fire", 'Item'), 'tool', 'nothing in the name: the Type says Item');
  assert.equal(itemKind('Bottle', 'Bottle'), 'potion');
  assert.equal(itemKind('Weird Egg', 'Trade item'), 'key');
  assert.equal(itemKind('Iron Ore', 'Material'), 'material');
});

test('a Type that says nothing known is "other"; no Type and nothing in the name keeps the initials', () => {
  assert.equal(itemKind('Odd Thing', 'Curio'), 'other');
  assert.equal(itemKind('Odd Thing'), undefined);
  assert.equal(itemKind('Odd Thing', '  '), undefined);
});
