// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedSettings, gameSettingsOf, pageNamesProblem, renamedPages, routeKey, settingsChanges, settingsContent, settingsOfRow, shortFor, type GameSettings } from './game-settings.ts';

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
  assert.deepEqual(settingsChanges(was, { madeBy: 'Tall Order' }), ['Who made it: Tall Order']);
  assert.deepEqual(settingsChanges({ madeBy: 'Tall Order' }, { madeBy: null }), ['Takes away the line on who made it']);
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

test("a renamed Page is sent with what it was called, and its address never is", () => {
  const units = { key: 'units', title: 'Units', short: 'Units' }, world = { key: 'world', title: 'World', short: 'World' };
  const renamed = renamedPages([units, world], [{ ...units, title: '  Heroes  and foes ', short: 'Heroes' }, world]);
  assert.deepEqual(renamed, { pages: [{ key: 'units', title: 'Heroes and foes', short: 'Heroes' }], before: [units] });
  const c = settingsContent(was, was, renamed);
  assert.deepEqual([c.game, c.before], [{ pages: renamed.pages }, { pages: [units] }]);
  assert.ok(gameSettingsOf(c));
  assert.deepEqual(settingsChanges(c.before, c.game), ['Renames the Page Units to Heroes and foes']);
  assert.deepEqual(settingsChanges({ pages: [units] }, { pages: [{ ...units, short: 'Cast' }] }), ["In the phone's bottom bar, Units is Cast"]);
  assert.deepEqual(renamedPages([units, world], [units, { ...world, title: 'World ' }]).pages, []);
  assert.deepEqual(settingsContent(was, { ...was, genre: 'Action' }, renamedPages([units], [units])).game, { genre: 'Action' });
});

test("a Page's word in the bottom bar follows its name, and two Pages never share a name", () => {
  assert.equal(shortFor('Last chances'), 'Last chances');
  assert.equal(shortFor('Hearts and Skulltulas'), 'Hearts');
  assert.equal(shortFor('The Lost Woods of Hyrule'), 'Lost');
  assert.equal(shortFor('Supercalifragilistic'), 'Supercalifra');
  assert.equal(pageNamesProblem([{ key: 'a', title: 'World', short: '' }, { key: 'b', title: ' ', short: '' }]), 'Every Page needs a name.');
  assert.match(pageNamesProblem([{ key: 'a', title: 'World', short: '' }, { key: 'b', title: 'world ', short: '' }]) ?? '', /^Two Pages are called world/);
  assert.equal(pageNamesProblem([{ key: 'a', title: 'World', short: '' }, { key: 'b', title: 'Units', short: '' }]), null);
});

test('a default skin is sent only when it changes, and says so', () => {
  assert.equal(was.defaultSkin, null);
  const now: GameSettings = { ...was, defaultSkin: 'pixel' };
  assert.deepEqual(changedSettings(was, now), { defaultSkin: 'pixel' });
  assert.deepEqual(settingsContent(was, now).before, { defaultSkin: null });
  assert.deepEqual(settingsChanges(was, { defaultSkin: 'pixel' }), ['Default skin: Pixel']);
});

test('My map is on or off, and a Draft says what it was', () => {
  const was = settingsOfRow({ title: 'X' });
  assert.equal(was.myMap, false);
  const now: GameSettings = { ...was, myMap: true };
  assert.deepEqual(settingsContent(was, now).game, { myMap: true });
  assert.deepEqual(settingsContent(was, now).before, { myMap: false });
  assert.match(settingsChanges(was, { myMap: true })[0], /^Turns on My map/);
  assert.deepEqual(settingsChanges(now, { myMap: false }), ['Turns off My map']);
});
