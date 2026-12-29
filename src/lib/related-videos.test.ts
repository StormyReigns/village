import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EntryContent, FieldDef } from '@/data/pages/types';
import { DESCRIPTION } from './fields.ts';
import { readHref, relatedTo } from './related-videos.ts';

const names = [
  { name: 'Iron Sword', href: '/g/fw/items/weapons.iron-sword' }, { name: 'Maria', href: '/g/fw/cast/units.maria' }, { name: 'Tobias', href: '/g/fw/cast/units.tobias' },
  { name: 'Silver Key', href: '/g/fw/items/keys.silver-key' }, { name: 'Bow', href: '/g/fw/items/weapons.bow' }, { name: 'My guide', href: '/g/fw/guides/how.my-guide' },
];
const fields: FieldDef[] = [
  { key: DESCRIPTION, label: 'In short', kind: 'text' }, { key: 'Steps', label: 'Steps', kind: 'steps' }, { key: 'Ending', label: 'Ending', kind: 'text', spoiler: true },
  { key: 'Uses', label: 'Uses', kind: 'links', to: 'armor' },
];
const guide = (description: string, steps = '', more: Partial<EntryContent> = {}): EntryContent => ({ name: 'My guide', description, sections: [{ label: 'Steps', text: steps }], categories: {}, ...more });
const ask = (e: EntryContent, how: { spoilers?: boolean; route?: string } = {}) =>
  relatedTo(e, { type: 'guide', fields }, { names, titles: { armor: { title: 'Armor' } }, route: (how.route ?? 'all') as 'all', spoilers: how.spoilers ?? false });

test('finds the entries a guide names, each once, not itself, and no name too short to be a link', () => {
  assert.deepEqual(ask(guide('My guide: take the iron sword and a Bow.', 'Talk to Maria\nGive Maria the Iron Sword'))!.entries, [
    { name: 'Iron Sword', page: 'items', block: 'weapons', slug: 'iron-sword' }, { name: 'Maria', page: 'cast', block: 'units', slug: 'maria' }]);
  assert.equal(ask(guide('Nothing in particular.')), null);
});

test('what a covered step or field names stays out until spoilers are on', () => {
  const g = guide('Talk to Maria', '||Tobias has the Silver Key||', { sections: [{ label: 'Steps', text: '||Tobias has it||' }, { label: 'Ending', text: 'The Silver Key' }] });
  assert.deepEqual(ask(g)!.entries.map((e) => e.name), ['Maria']);
  assert.deepEqual(ask(g, { spoilers: true })!.entries.map((e) => e.name), ['Maria', 'Tobias', 'Silver Key']);
});

test('only the reader\'s own route counts', () => {
  const g = guide('', 'Talk to Maria', { perRoute: { a: [{ label: 'Steps', text: 'Talk to Tobias' }] } as EntryContent['perRoute'] });
  assert.deepEqual(ask(g, { route: 'a' })!.entries.map((e) => e.name), ['Tobias']);
  assert.deepEqual(ask(g, { route: 'b' })!.entries.map((e) => e.name), ['Maria']);
});

test('a links field brings the Block it points at', () => {
  assert.deepEqual(ask(guide('', '', { sections: [{ label: 'Uses', text: 'Old Helm: for the cave' }] })), { game: 'fw', entries: [], blocks: [{ key: 'armor', title: 'Armor' }] });
});

test('reads where a link goes', () => {
  assert.deepEqual(readHref('/g/fw/items/weapons.iron-sword?x=1'), { game: 'fw', page: 'items', block: 'weapons', slug: 'iron-sword' });
  assert.equal(readHref('https://example.com'), undefined);
});
