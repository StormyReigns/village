import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarLabel, cardGame, highlights, nameRole, type LiveTable } from './avatar-card.ts';
import { gamePlace, SITE, TALK } from './chat-data.ts';

const name = (g: string) => ({ oot: 'OoT', fw: 'Fortune' })[g] ?? g;
const words = (...a: Parameters<typeof highlights>) => highlights(...a).map((h) => h.text);
const live: LiveTable[string] = { oot: [12, 3, 4, 0], fw: [1, 0, 0, 0] };

test('a game counts its own work, elsewhere all of it, unless the setting says otherwise', () => {
  assert.equal(cardGame(gamePlace('oot'), 'here'), 'oot');
  assert.equal(cardGame(SITE, 'here'), null);
  assert.equal(cardGame(TALK, 'here'), null);
  assert.equal(cardGame(gamePlace('oot'), 'overall'), null);
});

test('what they built, their badge and their title, three at most', () => {
  const rank = { changes: 90, founding: 12 };
  assert.deepEqual(words(live, rank, 'oot', name), ['12 entries live in OoT', 'Founding Builder #12', 'Keeper']);
  assert.deepEqual(words(live, rank, 'fw', name), ['1 entry live in Fortune', 'Founding Builder #12', 'Keeper']);
  assert.deepEqual(words(live, rank, null, name), ['13 entries live across 2 games', 'Founding Builder #12', 'Keeper']);
  assert.deepEqual(words(live, { changes: 5 }, null, name), ['13 entries live across 2 games', '3 fixes live in OoT', 'Artisan']);
  assert.deepEqual(words(live, undefined, 'oot', name), ['12 entries live in OoT', '3 fixes live in OoT', '4 confirmed by others']);
});

test('someone who helps: their helpful answers, after what they built', () => {
  assert.deepEqual(words({ oot: [0, 0, 0, 0, 0, 3] }, undefined, 'oot', name), ['3 helpful answers']);
  assert.deepEqual(words({ oot: [2, 0, 0, 0, 1, 1] }, undefined, 'oot', name), ['2 entries live in OoT', '1 helpful answer']);
  assert.equal(nameRole({ oot: [0, 0, 0, 0, 0, 3] }, undefined, 'oot'), null, 'helping is not moderating');
});

test('nothing built here: only their marks, never work from another game; a newcomer has none', () => {
  assert.deepEqual(words({ oot: [2, 0, 0, 0] }, { changes: 2, founder: true }, 'fw', name), ['Founder', 'Builder']);
  assert.deepEqual(words(undefined, undefined, null, name), []);
  assert.equal(avatarLabel('Kai', []), 'Kai');
  assert.equal(avatarLabel('Kai', highlights(live, undefined, 'fw', name)), 'Kai, 1 entry live in Fortune');
});

test('a name has a color for a moderator, and for a builder with an entry live: in this game, or in any outside one', () => {
  const who: LiveTable[string] = { oot: [3, 0, 0, 0, 1], fw: [1, 0, 0, 0] };
  assert.equal(nameRole(who, undefined, 'oot'), 'moderator');
  assert.equal(nameRole(who, undefined, 'fw'), 'builder');
  assert.equal(nameRole(who, undefined, null), 'moderator');
  assert.equal(nameRole({ fw: [0, 4, 2, 1] }, undefined, 'fw'), null, 'fixes alone are not an entry');
  assert.equal(nameRole({ fw: [5, 0, 0, 0] }, { changes: 5 }, 'oot'), null, 'built for another game');
  assert.equal(nameRole(undefined, { changes: 0, founder: true }, 'oot'), 'moderator');
  assert.equal(nameRole(undefined, undefined, null), null);
});
