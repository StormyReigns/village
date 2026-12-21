// Run with: npm test
// "Just built" says what changed (Build 20): one line per publish, stats by name, several fields as one row, no spoilers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeLine } from './change-line.ts';
import type { Block, EntryContent, FieldDef } from '../data/pages/types.ts';
import type { GameSymbol } from './symbol-library.ts';

const FIELDS: FieldDef[] = [
  { key: '@stats', label: 'Base stats', kind: 'chart' },
  { key: 'growths', label: 'Growths', kind: 'chart', stats: [{ key: 'growths.hp', label: 'HP' }, { key: 'growths.str', label: 'Str' }, { key: 'growths.mag', label: 'Mag' }] },
  { key: 'Class', label: 'Class', kind: 'tag' },
  { key: 'Secret', label: 'Secret', kind: 'tag', spoiler: true },
  { key: 'Recruit', label: 'Recruit', kind: 'longtext' },
  { key: 'Symbols', label: 'Symbols', kind: 'list', symbols: true },
] as FieldDef[];
const units = { id: 'units', type: 'characters', title: 'Units', icon: 'users', entries: [], stats: [{ key: 'hp', label: 'HP' }], fields: FIELDS } as unknown as Block;
const SYMBOLS: GameSymbol[] = [{ id: 'fire', name: 'Fire', glyph: 'flame', color: 'berry' }, { id: 'poison', name: 'Poison', glyph: 'skull', color: 'plum' }];
const anna = (over: Partial<EntryContent> = {}): EntryContent => ({ name: 'Anna', categories: { Class: 'Mage' }, sections: [], ...over });

test('one stat says its chart, name and both numbers', () => {
  assert.deepEqual(changeLine(anna({ stats: { 'growths.hp': 45 } }), anna({ stats: { 'growths.hp': 50 } }), units), { text: 'HP growth 45 to 50' });
  assert.deepEqual(changeLine(anna({ stats: { hp: 20 } }), anna({ stats: { hp: 22 } }), units), { text: 'HP 20 to 22' });
});

test('several stats of one chart make one row', () => {
  const line = changeLine(anna({ stats: { 'growths.hp': 45, 'growths.str': 30, 'growths.mag': 10 } }), anna({ stats: { 'growths.hp': 50, 'growths.str': 35, 'growths.mag': 15 } }), units);
  assert.deepEqual(line, { text: '3 stat growths' });
});

test('several fields from one publish make one row', () => {
  const line = changeLine(anna(), anna({ icon: 'https://x/anna.webp', stats: { 'growths.hp': 50 }, sections: [{ label: 'Recruit', text: 'Talk to her in chapter 3.' }] }), units);
  assert.equal(line?.text, 'Picture, Growths and 1 more');
  assert.equal(line?.image, 'https://x/anna.webp');
});

test('a picture shows the new picture; symbols show the ones added', () => {
  assert.deepEqual(changeLine(anna(), anna({ icon: 'https://x/a.webp' }), units), { text: 'Picture added', image: 'https://x/a.webp' });
  const sym = changeLine(anna({ sections: [{ label: 'Symbols', text: 'poison' }] }), anna({ sections: [{ label: 'Symbols', text: 'poison\nfire' }] }), units, SYMBOLS);
  assert.equal(sym?.text, 'Fire added');
  assert.deepEqual(sym?.symbols?.map((s) => s.id), ['fire']);
  assert.equal(changeLine(anna({ sections: [{ label: 'Symbols', text: 'poison' }] }), anna(), units, SYMBOLS)?.text, 'Symbols updated');
});

test('a tag shows its words; a spoiler tag or a write-up never does', () => {
  assert.equal(changeLine(anna(), anna({ categories: { Class: 'Sage' } }), units)?.text, 'Class Mage to Sage');
  assert.equal(changeLine(anna(), anna({ categories: { Class: 'Mage', Secret: 'The traitor' } }), units)?.text, 'Secret added');
  assert.equal(changeLine(anna({ sections: [{ label: 'Recruit', text: 'Old words' }] }), anna({ sections: [{ label: 'Recruit', text: 'New words' }] }), units)?.text, 'Recruit updated');
});

test('nothing to say: a new entry, or only housekeeping', () => {
  assert.equal(changeLine(undefined, anna(), units), null);
  assert.equal(changeLine(anna(), anna({ order: 3, wiki: false } as Partial<EntryContent>), units), null);
});
