import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeModTags, findModTags, modLabel, modTags, tagsFirst } from './mod-tags.ts';

const OOT = { id: 'ocarina-of-time', title: 'The Legend of Zelda: Ocarina of Time', shortTitle: 'Ocarina of Time', aliases: ['oot', 'zelda'] };
const FW = { id: 'fortunes-weave', title: "Fire Emblem: Fortune's Weave", shortTitle: "Fortune's Weave", aliases: ['fe', 'fire emblem'] };
const TOWER = { id: 'the-tower', title: 'The Tower', shortTitle: 'Tower', status: 'building' };
const games = [FW, OOT, TOWER];
const labels = (list: { label: string }[]) => list.map((t) => t.label);

test('"@" offers this game’s mods, then the ArchMods, then each game’s; without a game the ArchMods come first', () => {
  assert.deepEqual(labels(modTags(games, OOT.id)), ['oot-mods', 'archmods', 'fe-mods']);
  assert.deepEqual(labels(modTags(games, null)), ['archmods', 'fe-mods', 'oot-mods']);
  // One still being built is offered at home only.
  assert.deepEqual(labels(modTags(games, TOWER.id)), ['the-tower-mods', 'archmods', 'fe-mods', 'oot-mods']);
});

test('a short name two games share belongs to neither', () => {
  assert.equal(modLabel('zelda-two', [{ ...OOT, aliases: ['zelda'] }, { id: 'zelda-two', title: 'Z2', shortTitle: 'Z2', aliases: ['zelda'] }]), 'zelda-two-mods');
});

test('typing narrows it: a game by its name or short name, or "mods" for all', () => {
  const all = modTags(games, null), find = (q: string) => labels(findModTags(all, games, q));
  for (const q of ['oot', 'zelda', 'ocar', 'OoT-mods']) assert.deepEqual(find(q), ['oot-mods'], q);
  assert.deepEqual(find('weave'), ['fe-mods']);
  for (const q of ['mod', 'mods', 'moderators']) assert.equal(find(q).length, 3, q);
  assert.deepEqual(find('arch'), ['archmods']);
  assert.deepEqual(find('kestrel'), []);
  assert.deepEqual(find('?'), []);
  assert.deepEqual([tagsFirst(''), tagsFirst('a'), tagsFirst('oot')], [true, false, true]);
});

test('one typed by hand is a tag too: "@mods" is this game’s, or the ArchMods where there’s none', () => {
  const here = modTags(games, OOT.id), site = modTags(games, null);
  assert.equal(encodeModTags('@mods help!', here), '<@mods:ocarina-of-time> help!');
  assert.equal(encodeModTags('Help, @Moderators.', here), 'Help, <@mods:ocarina-of-time>.');
  assert.equal(encodeModTags('@mods', site), '<@archmods>');
  assert.equal(encodeModTags('(@fe-mods) and @archmods', here), '(<@mods:fortunes-weave>) and <@archmods>');
  for (const s of ['me@mods.com', '@modsy', '@mods-of-old', '<@mods:ocarina-of-time>']) assert.equal(encodeModTags(s, here), s);
});
