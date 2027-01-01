import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import type { Page } from '../data/pages/types.ts';
import { isThere } from './there.ts';

const pages = [
  { id: 'items', blocks: [{ id: 'weapons', entries: [{ id: 'iron-sword' }] }, { id: 'food', entries: [{ id: 'pie' }] }] },
  { id: 'classes', blocks: [{ id: 'all', entries: [{ id: 'mage' }] }] },
] as unknown as Page[];
const at = (page?: string, item?: string) => isThere(pages, { 'units-and-classes': 'classes' }, page, item);

test('what opens is there: a Page, a Block, an entry, either way it can be written', () => {
  for (const [p, i] of [[], ['items'], ['items', 'weapons'], ['items', 'iron-sword'], ['items', 'weapons.iron-sword']]) assert.equal(at(p, i), true, `${p}/${i}`);
});
test('what moved is there: a renamed Page, and an entry now on another Page', () => {
  assert.equal(at('units-and-classes'), true);
  assert.equal(at('items', 'mage'), true);
  assert.equal(at('units-and-classes', 'all.mage'), true);
});
test('a made-up Page or entry isn’t', () => {
  for (const [p, i] of [['nope'], ['items', 'nope'], ['items', 'weapons.nope'], ['items', '100%'], ['plans'], ['forum', 'nope'], ['constructor']]) assert.equal(at(p, i), false, `${p}/${i}`);
});
test('a game’s other screens, what players share and its pictures are there', () => {
  for (const [p, i] of [['credits'], ['forum'], ['forum', 'chat'], ['forums'], ['workshop'], ['plans', 'x'], ['tiers', 'x'], ['opengraph-image-1k0qsz'], ['items', 'opengraph-image-1']]) assert.equal(at(p, i), true, `${p}/${i}`);
});
test('no Pages to go by: never called missing', () => assert.equal(isThere([], undefined, 'nope'), true));

test('every screen a game has is known here', () => {
  const root = 'src/app/g/[game]', screens = ['(app)', '(forum)', '.'].flatMap((d) => readdirSync(`${root}/${d}`, { withFileTypes: true })).filter((f) => f.isDirectory() && !/^[[(]/.test(f.name)).map((f) => f.name);
  assert.ok(screens.length >= 8);
  for (const s of screens) assert.equal(at(s, ['my-map', 'plans', 'sheets', 'tiers'].includes(s) ? 'x' : undefined), true, s);
});
