// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findGames, gameFit, isShort, matchGames, nameStartsWith, namesOf } from './game-search.ts';
import { STARTER_GAMES } from '../data/games.ts';

const [fw, oot] = STARTER_GAMES;
const first = (q: string) => matchGames(STARTER_GAMES, q)[0]?.id;

test('short names, aliases and parts of the title find the game', () => {
  assert.equal(first('oot'), 'ocarina-of-time');
  assert.equal(first('zelda'), 'ocarina-of-time');
  assert.equal(first('Zelda'), 'ocarina-of-time');
  assert.equal(first('loz'), 'ocarina-of-time');
  assert.equal(first('fe'), 'fortunes-weave');
  assert.equal(first('fire emblem'), 'fortunes-weave');
  assert.equal(first("Fortune's Weave"), 'fortunes-weave');
  assert.equal(first('fortunes'), 'fortunes-weave');
  assert.equal(first('weave'), 'fortunes-weave');
  assert.equal(first('ocar'), 'ocarina-of-time');
});

test('a game without aliases is still found by its initials', () => {
  const g = { title: 'Stardew Valley', shortTitle: 'Stardew Valley', popularity: 3 };
  assert.equal(gameFit(g, 'sv'), 3);
  assert.equal(gameFit(g, 'star'), 2);
  assert.ok(namesOf({ title: 'The Legend of Zelda: Ocarina of Time', shortTitle: 'Ocarina of Time' }).initials.includes('oot'));
});

test('words that name nothing, or another game, are no match', () => {
  assert.equal(gameFit(oot, 'of'), 0);
  assert.equal(gameFit(oot, 'boots'), 0);
  assert.equal(gameFit(fw, 'zelda'), 0);
  assert.equal(gameFit(oot, 'fe'), 0);
  assert.deepEqual(matchGames(STARTER_GAMES, 'iron boots'), []);
});

test('the home finds games only: names, aliases and slips of the finger', () => {
  const ids = (q: string) => findGames(STARTER_GAMES, q).map((g) => g.id);
  for (const q of ['oot', 'zelda', 'Ocarina of Time', 'ocarnia', 'ocarnia of time', 'zelda ocarina']) assert.deepEqual(ids(q), ['ocarina-of-time'], q);
  for (const q of ['fe', 'fire emblem', 'fortunes weave', 'emblam']) assert.deepEqual(ids(q), ['fortunes-weave'], q);
  // Names from inside the games, genres, other games and nonsense.
  for (const q of ['Alexandra', 'Hover Boots', 'Fire Bow', 'Rina', 'Units', 'tactics', 'Fire Emblem Engage', 'of', 'Zzyzx Quest', '']) assert.deepEqual(ids(q), [], q);
});

test('short searches only keep names that start with them', () => {
  assert.ok(isShort('oot') && isShort('f e') && !isShort('boot'));
  assert.equal(nameStartsWith('Hover Boots', 'oot'), false);
  assert.equal(nameStartsWith('Dancer', 'oot'), false);
  assert.equal(nameStartsWith('Feather Sword', 'fe'), true);
  assert.equal(nameStartsWith('Iron Feather', 'fe'), true);
  assert.equal(nameStartsWith('Coffee', 'fe'), false);
});
