// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameFit, isShort, matchGames, nameStartsWith, namesOf } from './game-search.ts';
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

test('short searches only keep names that start with them', () => {
  assert.ok(isShort('oot') && isShort('f e') && !isShort('boot'));
  assert.equal(nameStartsWith('Hover Boots', 'oot'), false);
  assert.equal(nameStartsWith('Dancer', 'oot'), false);
  assert.equal(nameStartsWith('Feather Sword', 'fe'), true);
  assert.equal(nameStartsWith('Iron Feather', 'fe'), true);
  assert.equal(nameStartsWith('Coffee', 'fe'), false);
});
