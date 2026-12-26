import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasTag, joinTags, passesPicks, pickCounts, readTags, tagCounts, tagText, tagValues, togglePick, toggleTag } from './tags.ts';

const e = (job: string, home: string) => ({ categories: { Job: job, Home: home } });
const cast = [e('Burn\nFly', 'Warm'), e('Burn', 'Dark'), e('Fly', 'Bright'), e('Water', 'Dark'), e('', 'Dark')];

test('a tag reads the same with one value or several', () => {
  assert.deepEqual(tagValues('Clan leader'), ['Clan leader']);
  assert.deepEqual(tagValues(' Burn \n\nFly\nburn'), ['Burn', 'Fly']);
  assert.deepEqual(tagValues(undefined), []);
  assert.equal(tagText('Burn\nFly'), 'Burn, Fly');
  assert.equal(joinTags(['Burn', '', 'Fly', 'Burn']), 'Burn\nFly');
  // A comma inside a value is part of it: only a line starts another one.
  assert.deepEqual(tagValues('Swords, lances'), ['Swords, lances']);
});

test('an entry counts under every value it has', () => {
  assert.deepEqual(tagCounts(cast, 'Job'), [['Burn', 2], ['Fly', 2], ['Water', 1]]);
  assert.ok(hasTag(cast[0], 'Job', 'Fly'));
  assert.ok(!hasTag(cast[1], 'Job', 'Fly'));
  assert.equal(toggleTag('Burn', 'Fly'), 'Burn\nFly');
  assert.equal(toggleTag('Burn\nFly', 'Burn'), 'Fly');
});

test('picks combine, and a one-value tag swaps', () => {
  const burn = { key: 'Job', value: 'Burn' }, fly = { key: 'Job', value: 'Fly' }, dark = { key: 'Home', value: 'Dark' }, warm = { key: 'Home', value: 'Warm' };
  assert.deepEqual(cast.filter((x) => passesPicks(x, [burn, dark])), [cast[1]]);
  assert.deepEqual(cast.filter((x) => passesPicks(x, [burn, fly])), [cast[0]]);
  assert.deepEqual(togglePick([burn], fly, true), [burn, fly]);
  assert.deepEqual(togglePick([burn, dark], warm, false), [burn, warm]);
  assert.deepEqual(togglePick([burn, dark], dark, false), [burn]);
});

test('chips count what tapping them would leave, and never lead to nothing', () => {
  const burn = { key: 'Job', value: 'Burn' }, dark = { key: 'Home', value: 'Dark' };
  assert.deepEqual(pickCounts(cast, 'Home', [burn], false), { all: 2, values: [['Warm', 1], ['Dark', 1]] });
  // One value per entry: the other values stay, to swap to.
  assert.deepEqual(pickCounts(cast, 'Home', [dark], false), { all: 5, values: [['Warm', 1], ['Dark', 3], ['Bright', 1]] });
  // Several per entry: what's left has Burn too.
  assert.deepEqual(pickCounts(cast, 'Job', [burn], true), { all: 5, values: [['Burn', 2], ['Fly', 1]] });
  assert.deepEqual(pickCounts(cast, 'Job', [dark, { key: 'Job', value: 'Fly' }], true).values, [['Fly', 0]]);
});

test('a pasted cell takes lines or commas, and the list spelling', () => {
  const list = [{ name: 'Burn' }, { name: 'Fly' }, { name: 'Swords, lances' }];
  assert.equal(readTags('burn, Fly', list), 'Burn\nFly');
  assert.equal(readTags('burn\r\nfly', list), 'Burn\nFly');
  assert.equal(readTags('swords, lances', list), 'Swords, lances');
  assert.equal(readTags('', list), '');
});
