import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changes, inForce, readAmount, sections, summary, type Limit } from './limits.ts';

const video: Limit = {
  kind: 'video', section: 'Videos', title: 'Videos an hour', note: null, per_game: true, games: ['fw'],
  normal: { new: 10, villager: 10, starter: 10, mod: 10, archmod: null, admin: null }, village: { villager: 20, admin: 4 }, game: { villager: 0 },
};

test('a game’s own amount, else the village’s, else the normal one', () => {
  assert.equal(inForce(video, 'villager', true), 0);
  assert.equal(inForce(video, 'admin', true), 4);
  assert.equal(inForce(video, 'villager', false), 20);
  assert.equal(inForce(video, 'archmod', true), null);
});

test('the summary puts roles with the same amount together', () => {
  assert.equal(summary(video, false), 'New accounts 10 · Villagers 20 · Starters and Game mods 10 · ArchMods no limit · Admin 4');
  assert.equal(summary({ ...video, village: {} }, false), 'New accounts, Villagers, Starters and Game mods 10 · ArchMods and Admin no limit');
  assert.equal(summary({ ...video, village: {}, normal: { new: 5, villager: 5, starter: 5, mod: 5, archmod: 5, admin: 5 } }, false), 'Everyone 5');
});

test('only what changed is sent, and going back to what holds anyway drops the setting', () => {
  const now = { new: 10, villager: 20, starter: 10, mod: 10, archmod: null, admin: 4 };
  assert.deepEqual(changes(video, false, now), {});
  assert.deepEqual(changes(video, false, { ...now, villager: 10, admin: null, new: 0 }), { new: 0, villager: 'normal', admin: 'normal' });
  assert.deepEqual(changes(video, true, { ...now, villager: 20 }), { villager: 'normal' });
});

test('an amount is a whole number up to 1000', () => {
  assert.deepEqual(['0', ' 12 ', '1000', '1001', '', '-1', '1.5', 'ten'].map(readAmount), [0, 12, 1000, undefined, undefined, undefined, undefined, undefined]);
});

test('limits keep their order under their headings', () => {
  const l = (kind: string, section: string) => ({ ...video, kind, section });
  assert.deepEqual(sections([l('a', 'Chat'), l('b', 'Videos'), l('c', 'Chat')]).map((s) => [s.title, s.of.map((x) => x.kind).join('')]), [['Chat', 'ac'], ['Videos', 'b']]);
});
