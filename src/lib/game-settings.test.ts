// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedSettings, gameSettingsOf, routeKey, settingsChanges, settingsContent, settingsOfRow, type GameSettings } from './game-settings.ts';

const row = { title: 'Hollow Spire', short_title: 'Spire', platform: 'PC', release_date: '2027-02-01', genre: 'Metroidvania', shade: 'fantasy', cover: null, paths: null };
const was = settingsOfRow(row);

test('a row becomes settings, and only what changed is sent, with what it was', () => {
  assert.equal(was.shortTitle, 'Spire');
  const now: GameSettings = { ...was, platform: 'PC and Switch 2', shade: 'openworld' };
  assert.deepEqual(changedSettings(was, now), { platform: 'PC and Switch 2', shade: 'openworld' });
  const c = settingsContent(was, now);
  assert.deepEqual(c.before, { platform: 'PC', shade: 'fantasy' });
  assert.equal(c.name, 'New settings for Spire');
  assert.ok(gameSettingsOf(c));
  assert.equal(gameSettingsOf({ name: 'Wren', sections: [] }), null);
  assert.equal(gameSettingsOf({ game: {} }), null);
});

test('what a Draft changes, in words', () => {
  assert.deepEqual(settingsChanges(was, { platform: 'Switch 2', releaseDate: '2027-03-15', shade: 'cozy', cover: 'spire/a/b.webp' }),
    ['Played on Switch 2', 'Comes out March 15, 2027', 'Look: Cozy', 'Adds a cover picture']);
  const paths = { question: 'Which knight?', options: [{ key: 'ash', label: 'Ash', note: '' }, { key: 'iris', label: 'Iris', note: '' }] };
  assert.deepEqual(settingsChanges({ paths: null }, { paths }), ['Routes: "Which knight?" Ash, Iris']);
  assert.deepEqual(settingsChanges({ paths }, { paths: { question: 'Which knight are you?', options: [{ key: 'ash', label: 'Ash the Bold', note: '' }, paths.options[1], { key: 'rook', label: 'Rook', note: '' }] } }),
    ['The route question: "Which knight are you?"', 'Renames the route Ash to Ash the Bold', 'Adds the route Rook']);
});

test('routes the database handed back with their keys reordered are not a change; a new "when" is', () => {
  const asSaved = { question: 'Which knight?', options: [{ key: 'ash', label: 'Ash', note: '' }, { key: 'iris', label: 'Iris', note: '' }] };
  const fromDb = { options: [{ key: 'ash', note: '', label: 'Ash' }, { key: 'iris', note: '', label: 'Iris' }], question: 'Which knight?' };
  const base = settingsOfRow({ ...row, paths: fromDb });
  assert.deepEqual(changedSettings(base, { ...base, paths: asSaved }), {});
  const later = { ...asSaved, when: 'You choose in Chapter 3' };
  assert.deepEqual(changedSettings(base, { ...base, paths: later }), { paths: later });
  assert.deepEqual(settingsChanges({ paths: asSaved }, { paths: later }), ['When players choose: "You choose in Chapter 3"']);
});

test("a new route's key is plain and never one already there", () => {
  assert.equal(routeKey('Ash the Bold', []), 'ash-the-bold');
  assert.equal(routeKey('Ash', ['ash']), 'ash-2');
  assert.equal(routeKey('!!!', []), 'route');
});

test('what a symbol set Draft changes, in words', () => {
  const fire = { id: 'fire', name: 'Fire', glyph: 'Flame', color: 'berry' as const };
  const ice = { id: 'ice', name: 'Ice', glyph: 'Snowflake', color: 'sky' as const };
  const lines = settingsChanges({ symbols: [fire, ice] }, { symbols: [{ ...fire, name: 'Flame' }, { id: 'wind', name: 'Wind', glyph: 'Wind', color: 'teal' }] });
  assert.deepEqual(lines, ['Symbols: + Wind', 'Symbols: − Ice', 'Renames the symbol Fire to Flame']);
  assert.equal(settingsOfRow({ title: 'X', symbols: [fire] }).symbols?.length, 1);
});
