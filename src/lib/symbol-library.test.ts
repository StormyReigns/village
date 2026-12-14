import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIBRARY, SOURCE_GLYPHS, SOURCE_PRESETS, SYMBOL_GLYPHS, fromLibrary, gameSymbolsOf, sourceLine, symbolIds } from './symbol-library.ts';

test('every symbol and source glyph can be drawn (it is in Icon.tsx)', () => {
  const icons = readFileSync(new URL('../components/Icon.tsx', import.meta.url), 'utf8');
  const map = icons.slice(icons.indexOf('const ICONS'), icons.indexOf('};', icons.indexOf('const ICONS')));
  for (const g of [...SYMBOL_GLYPHS, ...SOURCE_GLYPHS]) assert.match(map, new RegExp(`\\b${g}\\b`), `${g} is in ICONS`);
});

test('the library has one id each, and the SQL check knows every glyph', () => {
  assert.equal(new Set(LIBRARY.map((s) => s.id)).size, LIBRARY.length);
  const sql = readFileSync(new URL('../../supabase/migrations/20261215000000_item_symbols.sql', import.meta.url), 'utf8');
  for (const g of SYMBOL_GLYPHS) assert.ok(sql.includes(`'${g}'`), `${g} is allowed by game_symbols_ok`);
});

test("a game's set is read carefully", () => {
  assert.equal(gameSymbolsOf(null), undefined);
  assert.deepEqual(gameSymbolsOf([]), []);
  assert.deepEqual(gameSymbolsOf([
    { id: 'fire', name: ' Fire ', glyph: 'Flame', color: 'berry' },
    { id: 'fire', name: 'Again', glyph: 'Flame', color: 'berry' },
    { id: 'Bad', name: 'x', glyph: 'Flame', color: 'berry' },
    { id: 'rocket', name: 'Rocket', glyph: 'Rocket', color: 'berry' },
    { id: 'red', name: 'Red', glyph: 'Flame', color: '#f00' },
  ]), [{ id: 'fire', name: 'Fire', glyph: 'Flame', color: 'berry' }]);
});

test('a second symbol from one library entry gets its own id', () => {
  const fire = LIBRARY.find((s) => s.id === 'fire')!;
  const one = fromLibrary(fire, []);
  assert.equal(one.id, 'fire');
  assert.equal(fromLibrary(fire, [one]).id, 'fire-2');
});

test('symbol ids on an item are only ones in the set, each once', () => {
  const set = [{ id: 'fire', name: 'Fire', glyph: 'Flame', color: 'berry' as const }];
  assert.deepEqual(symbolIds('fire\nwater\nfire\n', set), ['fire']);
});

test('a source line splits into its kind and where', () => {
  assert.deepEqual(sourceLine('shop: Dagsion Armorer', SOURCE_PRESETS), { kind: SOURCE_PRESETS[0], text: 'Dagsion Armorer' });
  assert.deepEqual(sourceLine('Dagsion: trade 2 Roca', SOURCE_PRESETS), { text: 'Dagsion: trade 2 Roca' });
});
