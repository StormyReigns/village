// Run with: node --test src/lib/recipes.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, FieldDef } from '../data/pages/types.ts';
import { DESCRIPTION, RECIPE_FIELDS, johnDoe } from './fields.ts';
import type { BlockLinks } from './entry-links.ts';
import { listOrder, showsBoard, tickWord } from './collect.ts';
import { kindOf } from './block-types.ts';
import { setupChanges } from './setup-draft.ts';
import { hasNumber, haveLine, isRecipes, numberAsked, recipeOf, recipeParts, sidesOf, thingsLine, withParts } from './recipes.ts';

// A habitats list as it is today: numbered, grouped, what to place, and who comes from another Block.
const plain: FieldDef[] = [
  { key: 'Group', label: 'Group', kind: 'tag', group: true, ticked: 'built', choices: [{ name: 'A' }, { name: 'B' }] },
  { key: 'No', label: 'No.', kind: 'number', tile: true },
  { key: 'Place', label: 'What to place', kind: 'links', to: 'gear' },
  { key: '@from:cast.Spots', label: 'Who comes', kind: 'links', left: 'to meet' },
  { key: 'Tips', label: 'Good to know', kind: 'longtext' },
  { key: DESCRIPTION, label: 'Description', kind: 'longtext' },
];
const on = (fields: FieldDef[]) => fields.map((f) => (f.key === DESCRIPTION ? { ...f, recipes: true } : f));
const block = { id: 'spots', type: 'checklist' as const, fields: on(plain) };
const entry = (id: string, name: string, no: string, place: string, group = 'A'): Entry => ({ id, name, categories: { Group: group }, sections: [{ label: 'No', text: no }, { label: 'Place', text: place }].filter((s) => s.text) });
const links: BlockLinks = {
  targets: { gear: { title: 'Gear', tint: 'sun', type: 'items', rows: [{ name: 'Tall Grass', id: 'grass', href: '/g/x/gear/grass' }, { name: 'Lantern', id: 'lantern', href: '/g/x/gear/lantern' }] } },
  incoming: { spots: [{ key: 'cast.Spots', label: 'Who comes', where: 'Cast', tint: 'sky', tick: 'recruited:cast.', byName: { campfire: [{ name: 'Ember', id: 'ember', href: '/g/x/cast/ember', note: 'at night' }, { name: 'Brook', id: 'brook', href: '/g/x/cast/brook', note: '', routes: ['dietrich'] }] } }] },
};
const keys = (p: ReturnType<typeof recipeParts>) => Object.fromEntries(Object.entries(p).map(([k, f]) => [k, f.key]));

test('the look is on only where Set up turned it on, and only on a Checklist', () => {
  assert.equal(isRecipes({ type: 'checklist', fields: plain }), false);
  assert.equal(isRecipes(block), true);
  assert.equal(isRecipes({ ...block, type: 'timeline' }), false);
  assert.equal(showsBoard({ type: 'checklist', fields: plain }, 275, false), true);
  assert.equal(showsBoard(block, 275, false), false);
  assert.equal(kindOf(block).name, 'Recipes');
  assert.equal(kindOf({ type: 'checklist', fields: plain }).name, 'Checklist');
});

test('which field is which is guessed, and a pick wins', () => {
  assert.deepEqual(keys(recipeParts(block)), { number: 'No', needs: 'Place', gives: '@from:cast.Spots', how: 'Tips' });
  // What links here shows even before Set up has placed it.
  const bare = { ...block, fields: block.fields.filter((f) => !f.key.startsWith('@from')) };
  assert.equal(recipeParts(bare).gives, undefined);
  assert.equal(recipeParts(bare, sidesOf(block, links)).gives?.key, '@from:cast.Spots');
  const picked = { ...block, fields: withParts(block.fields, { needs: 'Place', how: DESCRIPTION }) };
  assert.deepEqual(keys(recipeParts(picked, sidesOf(block, links))), { needs: 'Place', how: DESCRIPTION });
  // A field that was switched off isn't a part any more.
  assert.deepEqual(keys(recipeParts({ ...picked, fields: picked.fields.map((f) => (f.key === 'Place' ? { ...f, off: true } : f)) })), { how: DESCRIPTION });
});

test('a tile says the number, what it needs with how many, and who comes', () => {
  const r = recipeOf(entry('campfire', 'Campfire', 'No. 12', 'Tall Grass ×4\nLantern (any)\nWarm air: a breeze'), block, recipeParts(block), links);
  assert.equal(r.number, '12');
  assert.deepEqual(r.needs.map((n) => [n.name, n.amount, n.note, n.hold]), [['Tall Grass', 4, '', 'got:gear.grass'], ['Lantern (any)', undefined, '', 'got:gear.lantern'], ['Warm air', undefined, 'a breeze', undefined]]);
  assert.deepEqual(r.gives.map((g) => [g.name, g.note, g.hold]), [['Ember', 'at night', 'recruited:cast.ember'], ['Brook', '', 'recruited:cast.brook']]);
  // Each knows which entry it is, so holding it offers what that entry's own hold does.
  assert.deepEqual([...r.needs, ...r.gives].map((t) => t.at), ['gear.grass', 'gear.lantern', undefined, 'cast.ember', 'cast.brook']);
  const onA = recipeOf(entry('campfire', 'Campfire', '12', ''), block, recipeParts(block), links, 'cai');
  assert.deepEqual([onA.gives.map((g) => g.name), onA.elsewhere], [['Ember'], 1]);
});

test('plain words and lists work as well as links', () => {
  const dish = { id: 'dishes', type: 'checklist' as const, fields: RECIPE_FIELDS };
  const e: Entry = { id: 'soup', name: 'Soup', categories: {}, sections: [{ label: 'Needs', text: 'Carrot ×2\nSalt: a pinch' }, { label: 'Gives', text: 'Heals 40' }] };
  const r = recipeOf(e, dish, recipeParts(dish), { targets: {}, incoming: {} });
  assert.equal(thingsLine(r.needs), 'Carrot ×2, Salt');
  assert.equal(thingsLine(r.gives), 'Heals 40');
  assert.equal(johnDoe(dish).name, 'Campfire');
});

test('what the player has: nothing said until something is marked, and never "all" where an amount matters', () => {
  const need = (name: string, amount?: number) => ({ name, note: '', hold: `got:g.${name}`, ...(amount ? { amount } : {}) });
  const has = (...names: string[]) => (k: string) => names.some((n) => k === `got:g.${n}`);
  const three = [need('a'), need('b'), need('c')];
  assert.equal(haveLine(three, has()), null);
  assert.deepEqual(haveLine(three, has('a', 'b')), { text: 'You have 2 of 3', all: false });
  assert.deepEqual(haveLine(three, has('a', 'b', 'c')), { text: 'You have it all', all: true });
  assert.deepEqual(haveLine([need('a', 4), need('b')], has('a', 'b')), { text: 'You have some of each', all: false });
  assert.deepEqual(haveLine([need('a', 10)], has('a')), { text: 'You have some', all: false });
  // Something that can't be marked is never counted as had.
  assert.deepEqual(haveLine([need('a'), { name: 'Warm air', note: '' }], has('a')), { text: 'You have 1 of 2', all: false });
});

test('recipes go by their number, group by group, or straight down without groups', () => {
  const list = [entry('c', 'C', '10', '', 'B'), entry('b', 'B', '3', ''), entry('a', 'A', '2', ''), entry('x', 'X', '', '')];
  assert.deepEqual(listOrder(list, block, true).map((e) => e.id), ['a', 'b', 'x', 'c']);
  assert.deepEqual(listOrder(list, { ...block, fields: block.fields.filter((f) => f.key !== 'Group') }, false).map((e) => e.id), ['a', 'b', 'c', 'x']);
});

test('the word for a ticked one', () => {
  assert.equal(tickWord(block), 'built');
  assert.equal(tickWord({ type: 'checklist', fields: RECIPE_FIELDS }), 'made');
  assert.equal(tickWord({ type: 'checklist', fields: RECIPE_FIELDS.map((f) => (f.recipes ? { ...f, ticked: 'Cooked' } : f)) }), 'cooked');
});

test('a search for a number', () => {
  assert.deepEqual(['12', '#12', 'No. 12', 'no 7', 'tall 12', 'grass'].map(numberAsked), [12, 12, 12, 7, null, null]);
  const f = plain[1];
  assert.deepEqual([hasNumber(entry('a', 'A', '012', ''), f, 12), hasNumber(entry('a', 'A', '112', ''), f, 12), hasNumber(entry('a', 'A', '', ''), f, 12)], [true, false, false]);
});

test('Set up’s change says it in words', () => {
  const said = setupChanges({ type: 'checklist', fields: plain }, { fields: withParts(on(plain), { number: 'No', needs: 'Place', gives: '@from:cast.Spots' }) });
  assert.deepEqual(said, ['Shows each entry as a recipe: a picture, what it needs and what it gives', 'Number: No.', 'What it needs: What to place', 'What it gives: Who comes']);
});
