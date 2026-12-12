// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Block, Entry } from '../data/pages/types.ts';
import { factsText, shareFacts } from './share-facts.ts';

const routes = { cai: 'Cai', leda: 'Leda', dietrich: 'Dietrich', theodora: 'Theodora' };
const units: Block = {
  id: 'units', type: 'characters', title: 'Units', icon: 'Users', entries: [],
  stats: ['HP', 'Str', 'Mag', 'Spd', 'Dex', 'Def', 'Res', 'Lck', 'Cha'].map((l) => ({ key: l.toLowerCase(), label: l, better: 'high' as const })),
  fields: [
    { key: 'Group', kind: 'tag', label: 'Group' },
    { key: 'Role or class', kind: 'tag', label: 'Role or class' },
    { key: 'Location', kind: 'place', label: 'Location' },
    { key: 'Time of arrival', kind: 'when', label: 'Time of arrival' },
    { key: '@stats', kind: 'chart', label: 'Stat Growths' },
    { key: '@description', kind: 'longtext', label: 'Description' },
    { key: 'Recruit', kind: 'longtext', label: 'How to recruit' },
    { key: 'Secret', kind: 'longtext', label: 'Secret ending', spoiler: true },
    { key: 'Playable', kind: 'playable', label: 'Playable or NPC' },
  ],
};
const alexandra: Entry = {
  id: 'alexandra', name: 'Alexandra', sections: [{ label: 'Secret', text: 'She is the queen' }],
  categories: { Group: 'Clan leader', Playable: 'Playable' },
  description: 'Appears around 5/29.',
  stats: { hp: 30, str: 35, mag: 35, spd: 55, dex: 45, def: 30, res: 40, lck: 50, cha: 50 },
  perRoute: {
    cai: [{ label: 'Recruit', text: 'Support 2, Renown 7' }], leda: [{ label: 'Recruit', text: 'Support 3, Renown 10' }],
    dietrich: [{ label: 'Recruit', text: 'Support 3, Renown 8' }], theodora: [{ label: 'Recruit', text: 'Support 1, Renown 6' }],
  },
};

test('a unit: its role, every recruit route, when it joins, and its numbers', () => {
  const f = shareFacts(units, alexandra, routes);
  assert.equal(f.line, 'Clan leader');
  assert.deepEqual(f.fields, [
    { label: 'Recruit', lines: ['Cai: Support 2, Renown 7', 'Leda: Support 3, Renown 10', 'Dietrich: Support 3, Renown 8', 'Theodora: Support 1, Renown 6'] },
    { label: 'Joins', lines: ['Appears around 5/29.'] },
  ]);
  assert.equal(f.stats?.label, 'Stat Growths');
  assert.deepEqual(f.stats?.items.slice(0, 3), [{ short: 'HP', value: 30 }, { short: 'STR', value: 35 }, { short: 'MAG', value: 35 }]);
  assert.equal(f.stats?.items.length, 9);
  assert.ok(!JSON.stringify(f).includes('queen'), 'a spoiler field stays hidden');
  assert.match(factsText(f), /^Clan leader · Recruit: Cai: Support 2, Renown 7; Leda: /);
});

test('a "when" field says when; a plain description is "About"', () => {
  const f = shareFacts(units, { ...alexandra, description: 'A proud leader of her clan.', sections: [{ label: 'Time of arrival', text: 'Chapter 5' }] }, routes);
  assert.deepEqual(f.fields.map((x) => x.label), ['Recruit', 'Joins', 'About']);
  assert.deepEqual(f.fields[1].lines, ['Chapter 5']);
});

test('a weapon: rank and type, where to get it first, its numbers', () => {
  const weapons: Block = { id: 'w', type: 'items', title: 'Weapons', icon: 'Sword', entries: [], stats: [{ key: 'mt', label: 'Might', better: 'high' }, { key: 'hit', label: 'Hit', better: 'high' }] };
  const f = shareFacts(weapons, { id: 'iron', name: 'Iron Sword', categories: { Rank: 'D', 'Weapon type': 'Sword' }, stats: { mt: 9, hit: 90 }, sections: [{ label: 'Where to get it', text: 'Sold at Dagsion Armorer\nAlso dropped by bandits' }] });
  assert.equal(f.line, 'D-rank Sword');
  assert.deepEqual(f.fields, [{ label: 'Where to get it', lines: ['Sold at Dagsion Armorer', 'Also dropped by bandits'] }]);
  assert.deepEqual(f.stats?.items.map((s) => s.value), [9, 90]);
});

test('spoilers and guides', () => {
  assert.deepEqual(shareFacts(units, { ...alexandra, spoiler: true }).fields, [{ label: 'Spoiler', lines: ['Open it in the app to read.'] }]);
  const guides: Block = { id: 'g', type: 'guide', title: 'How to', icon: 'BookOpen', entries: [] };
  const g = shareFacts(guides, { id: 'x', name: 'Beat the boss', categories: {}, sections: [{ label: 'Steps', text: 'Level up\n||Use Fabio||' }] });
  assert.deepEqual(g.steps, ['Level up', 'A spoiler: open it in the app to read']);
});
