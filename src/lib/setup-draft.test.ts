// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, setupChanges, setupContent, setupOf, setupTitle } from './setup-draft.ts';
import type { FieldDef } from '../data/pages/types.ts';

const KIND: FieldDef = { key: 'Kind', label: 'Kind', kind: 'tag' };
const LEVEL: FieldDef = { key: 'Level', label: 'Level', kind: 'number' };
const block = { type: 'characters' as const, fields: [KIND, LEVEL], stats: [{ key: 'hp', label: 'HP', better: 'high' as const }] };

test('the title names the Block, and a map says map', () => {
  assert.equal(setupTitle('Units', 'fields'), 'New setup for Units');
  assert.equal(setupTitle('Places', 'map'), 'New map for Places');
});

test('the content carries the setup as the Block has it now, exactly', () => {
  const c = setupContent({ title: 'Units', ...block }, { fields: [KIND], stats: null });
  assert.deepEqual(c.before, { fields: [KIND, LEVEL], stats: block.stats });
  assert.equal(c.name, 'New setup for Units');
  assert.deepEqual(setupContent({ title: 'Party', planSetup: undefined }, { plan: { roster: 'units' } }).before, { plan: null });
  assert.deepEqual(setupContent({ title: 'Places', map: undefined }, { map: { picture: 'p', w: 1, h: 1 } }).before, { map: null });
});

test('setupOf reads a setup Draft and nothing else', () => {
  assert.ok(setupOf({ setup: { fields: [] } }));
  assert.ok(setupOf({ setup: { plan: { roster: 'u' } } }));
  assert.equal(setupOf({ name: 'Wren', sections: [] }), null);
  assert.equal(setupOf({ setup: { fields: 'x' } }), null);
  assert.equal(setupOf(null), null);
});

test('a Checklist that starts over says when, once', () => {
  const list = { type: 'checklist' as const, fields: [{ key: 'Before', label: 'Deadline', kind: 'when' as const, off: true }] };
  const daily = [{ ...list.fields[0], over: { every: 'day' as const, at: 5 } }];
  assert.deepEqual(setupChanges(list, { fields: daily, stats: null }), ["The list starts over every day at 5:00 am, by the player's clock"]);
  assert.deepEqual(setupChanges({ ...list, fields: daily }, { fields: list.fields, stats: null }), ['The list no longer starts over']);
  assert.deepEqual(setupChanges({ ...list, fields: daily }, { fields: daily, stats: null }), []);
});

test('field changes read as a Builder would say them', () => {
  const changes = setupChanges(block, {
    fields: [{ ...LEVEL, off: true }, { ...KIND, label: 'Type', choices: [{ name: 'Boss' }, { name: 'Regular' }] }, { key: 'Weakness', label: 'Weakness', kind: 'list' }],
    stats: [{ key: 'hp', label: 'HP', better: 'high' }, { key: 'def', label: 'Def', better: 'high' }],
  });
  assert.deepEqual(changes, [
    'Switches off Level',
    'Renames Kind to Type',
    'Choices for Type: Boss, Regular',
    'Adds Weakness (list)',
    'Puts the fields in a new order',
    'Stats: HP, Def',
  ]);
});

test('a Checklist board: grouping, the board, counting, and rewards and sets read in words', () => {
  const area: FieldDef = { key: 'Area', label: 'Area', kind: 'tag' };
  const kind: FieldDef = { key: 'Kind', label: 'Kind', kind: 'tag', choices: [{ name: 'Gold Skulltula' }, { name: 'Piece of Heart' }] };
  const list = { type: 'checklist' as const, fields: [area, kind] };
  assert.deepEqual(setupChanges(list, {
    fields: [{ ...area, group: true, board: 'always' }, { ...kind, count: true, choices: [
      { name: 'Gold Skulltula', rewards: [{ at: 10, what: "Adult's Wallet" }, { at: 50, what: 'Piece of Heart' }] },
      { name: 'Piece of Heart', every: 4, makes: 'Heart' },
    ] }],
  }), [
    'Groups the list by Area',
    'Shows the list as a board always',
    'Counts by Kind at the top of the board',
    "Rewards for Gold Skulltula: 10 Adult's Wallet, 50 Piece of Heart",
    'Every 4 Piece of Heart make one Heart',
  ]);
});

test('a Checklist filter: who can filter, and a choice that counts as others', () => {
  const who: FieldDef = { key: 'Who', label: 'Who and when', kind: 'tag', choices: [{ name: 'Child' }, { name: 'Adult' }, { name: 'Either age' }] };
  assert.deepEqual(setupChanges({ type: 'checklist' as const, fields: [who] }, {
    fields: [{ ...who, filter: true, choices: [{ name: 'Child' }, { name: 'Adult' }, { name: 'Either age', also: ['Child', 'Adult'] }] }],
  }), ['Either age counts as Child and Adult when filtering', 'Players can filter by Who and when']);
  const kind: FieldDef = { key: 'Kind', label: 'Kind', kind: 'tag', count: true, choices: [{ name: 'Gold Skulltula' }] };
  assert.deepEqual(setupChanges({ type: 'checklist' as const, fields: [kind] }, { fields: [{ ...kind, choices: [{ name: 'Gold Skulltula', symbol: 'Skull' }] }] }),
    ['Gives Gold Skulltula the Skull symbol']);
});

test('a removed field and an unchanged setup', () => {
  assert.deepEqual(setupChanges(block, { fields: [KIND], stats: block.stats }), ['Removes Level']);
  assert.deepEqual(setupChanges(block, { fields: [KIND, LEVEL], stats: block.stats }), []);
});

test('a Block with no fields of its own starts from its usual ones', () => {
  const changes = setupChanges({ type: 'characters' }, { fields: [{ key: 'Weakness', label: 'Weakness', kind: 'list' }] });
  assert.ok(changes.includes('Adds Weakness (list)'));
  assert.ok(changes.some((c) => c.startsWith('Removes ')));
});

test('a Planner and a map', () => {
  const names = (k: string) => ({ units: 'Units', gear: 'Gear', classes: 'Classes' })[k] ?? k;
  assert.deepEqual(setupChanges({ type: 'planner', planSetup: { roster: 'units' } },
    { plan: { roster: 'units', size: 12, classes: 'classes', slots: [{ key: 'weapon', label: 'Weapon', from: 'gear' }] } }, names),
  ['A party holds 12 at most', 'Class steps come from Classes', 'Adds the gear slot Weapon (from Gear)']);
  assert.deepEqual(setupChanges({ type: 'collection' }, { map: { picture: 'a', w: 1, h: 1, credit: 'Map: Game8' } }), ['Adds a map picture', 'Credit: Map: Game8']);
  assert.deepEqual(setupChanges({ type: 'collection', map: { picture: 'a', w: 1, h: 1 } }, { map: { picture: 'b', w: 1, h: 1 } }), ['A new map picture']);
});

test('a new type: its title, what it changes, and what it started from', () => {
  assert.equal(setupTitle('Foes', 'type', 'characters'), 'Foes as a Characters Block');
  assert.equal(setupTitle('Bag', 'type', 'items'), 'Bag as an Items Block');
  const c = setupContent({ title: 'Items', type: 'collection' }, { type: 'items' });
  assert.deepEqual(c.before, { type: 'collection' });
  assert.equal(c.name, 'Items as an Items Block');
  assert.ok(setupOf({ setup: { type: 'items' } }));
  assert.deepEqual(setupChanges({ type: 'collection' }, { type: 'items' }), ["Makes it an Items Block (it was a Collection). Set it up once it's in"]);
});

test('a map Draft names its straightening, labels and zones', () => {
  const corners = [{ x: 30, y: 20 }, { x: 70, y: 20 }, { x: 95, y: 90 }, { x: 5, y: 90 }] as const;
  const zone = { id: 'z-1', name: 'Greenmere', points: [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 9, y: 9 }] };
  const was = { picture: 'a', w: 1, h: 1, labels: [{ id: 'l-1', text: 'Ashpeaks', x: 1, y: 1, size: 'm' as const }, { id: 'l-2', text: 'Old note', x: 2, y: 2, size: 's' as const }], zones: [zone] };
  const now = {
    picture: 'a', w: 1, h: 1, straight: { corners: [...corners] as never, picture: 'f', w: 800, h: 600 },
    labels: [{ id: 'l-1', text: 'The Ashpeaks', x: 1, y: 1, size: 'l' as const }, { id: 'l-3', text: 'Gull Isle', x: 5, y: 5, size: 'm' as const }],
    zones: [{ ...zone, name: 'Greenmere Vale', color: 'green' as const, link: { page: 'world', block: 'regions', entry: 'greenmere' } }, { ...zone, id: 'z-2', name: 'Dunelands' }],
  };
  assert.deepEqual(setupChanges({ type: 'collection', map: was }, { map: now }), [
    'Straightens the map',
    'Renames the label “Ashpeaks” to “The Ashpeaks”', 'Adds the label “Gull Isle”', 'Removes the label “Old note”',
    'Renames the zone “Greenmere” to “Greenmere Vale”', 'Links the zone “Greenmere Vale” to an entry', 'Recolors the zone “Greenmere Vale”', 'Adds the zone “Dunelands”',
  ]);
  // The same corners in a new flat copy are the same straightening; taking it off says so.
  assert.deepEqual(setupChanges({ type: 'collection', map: now }, { map: { ...now, straight: { ...now.straight, picture: 'g' } } }), []);
  assert.deepEqual(setupChanges({ type: 'collection', map: now }, { map: { ...now, straight: undefined } }), ['No longer straightened']);
});

test('a tag that can have more than one says so, both ways', () => {
  const one: FieldDef = { key: 'Job', label: 'Job', kind: 'tag' }, several: FieldDef = { ...one, many: true };
  assert.deepEqual(setupChanges({ type: 'characters' as const, fields: [one] }, { fields: [several] }), ['Job can have more than one']);
  assert.deepEqual(setupChanges({ type: 'characters' as const, fields: [several] }, { fields: [one] }), ['Job goes back to one each']);
});

test('a setup says when a tag starts or stops showing another Block', () => {
  const tag = { key: 'Likes', label: 'Likes', kind: 'tag' as const }, shows = { block: 'gear', tag: 'Counts as' };
  const say = (was: object, now: object) => setupChanges({ type: 'characters', fields: [{ ...tag, ...was }] }, { fields: [{ ...tag, ...now }] }, () => 'Gear');
  assert.deepEqual(say({}, { shows }), ['Tapping a value of Likes also shows Gear with it']);
  assert.deepEqual(say({ shows }, {}), ['Tapping a value of Likes no longer shows another Block']);
  assert.deepEqual(say({ shows }, { shows: { ...shows } }), []);
});

test('a setup says when a tag starts or stops saying its name', () => {
  const tag = { key: 'Help', label: 'Needs help from', kind: 'tag' as const };
  const say = (was: object, now: object) => setupChanges({ type: 'items', fields: [{ ...tag, ...was }] }, { fields: [{ ...tag, ...now }] });
  assert.deepEqual(say({}, { named: true }), ['Needs help from says its name before the value']);
  assert.deepEqual(say({ named: true }, {}), ['Needs help from shows only the value']);
  assert.deepEqual(say({ named: false }, {}), []);
});

test('a setup says when cards start or stop listing who goes well together', () => {
  const likes = { key: 'Likes', label: 'Likes', kind: 'tag' as const, many: true }, home = { key: 'Home', label: 'Ideal home', kind: 'tag' as const };
  const pairs = { label: 'Good housemates', same: 'Home' };
  const say = (was: object, now: object) => setupChanges({ type: 'characters', fields: [{ ...likes, ...was }, home] }, { fields: [{ ...likes, ...now }, home] });
  assert.deepEqual(say({}, { pairs }), ['Cards list who shares the most Likes, called "Good housemates", only with the same Ideal home']);
  assert.deepEqual(say({ pairs }, { pairs: { ...pairs, most: 4 } }), ['Cards list who shares the most Likes, called "Good housemates", only with the same Ideal home, and players can put up to 4 together']);
  assert.deepEqual(say({ pairs }, {}), ['Cards no longer list who shares the most Likes']);
});

test('a default view travels only when it changes, and says so in words', () => {
  const now = { title: 'Units', ...block, defaultView: 'profiles' };
  assert.equal('view' in setupContent(now, { fields: block.fields }).before, false);
  assert.equal(setupContent(now, { fields: block.fields, view: 'list' }).before.view, 'profiles');
  assert.deepEqual(setupChanges(now, { fields: block.fields, stats: block.stats, view: 'list' }), ['Opens as List']);
  assert.deepEqual(setupChanges(now, { fields: block.fields, stats: block.stats, view: null }), ['No default view: it opens the way the app picks']);
});

test('how big pictures show, in words', () => {
  const map: FieldDef = { key: 'Map', label: 'Map', kind: 'picture' }, steps: FieldDef = { key: 'Steps', label: 'Steps', kind: 'steps' };
  const says = (was: FieldDef[], now: FieldDef[]) => setupChanges({ ...block, fields: was }, { fields: now, stats: block.stats });
  assert.deepEqual(says([KIND], [KIND, { ...map, full: true }]), ['Adds Map (picture, as wide as the card)']);
  assert.deepEqual(says([map], [{ ...map, full: true }]), ['Shows Map as wide as the card']);
  assert.deepEqual(says([{ ...steps, full: true }], [steps]), ['Shows the pictures in Steps small']);
});

test('one of several maps: added, renamed, taken out, each from what the database holds', () => {
  const first = { picture: 'a', w: 1, h: 1 }, cave = { id: 'm-cave', name: 'The cave', picture: 'b', w: 1, h: 1 };
  const block = { title: 'Places', map: first, maps: [cave] };
  const next = { name: 'Upper floor', picture: 'c', w: 1, h: 1 };
  const adds = setupContent(block, { map: next, mapId: 'm-new' });
  assert.equal(adds.name, 'New map for Places: Upper floor');
  assert.deepEqual(adds.before, { map: null });
  assert.deepEqual(setupChanges({ type: 'collection' }, adds.setup), ['Adds the map “Upper floor” beside the ones it has']);
  const renames = setupContent(block, { map: { ...cave, name: 'Old cave' }, mapId: 'm-cave' });
  assert.deepEqual(renames.before, { map: cave });
  assert.deepEqual(setupChanges({ type: 'collection', map: cave }, renames.setup), ['Renames the map “The cave” to “Old cave”']);
  const out = setupContent(block, { map: null, mapId: 'm-cave' });
  assert.equal(out.name, 'Places without The cave');
  assert.ok(setupOf(out), 'taking a map out is a setup Draft too');
  assert.equal(kindOf(out.setup), 'map');
  assert.deepEqual(setupChanges({ type: 'collection', map: cave }, out.setup), ['Takes out the map “The cave”']);
  assert.deepEqual(setupChanges({ type: 'collection', map: first }, { map: { ...first, name: 'The town' } }), ['Names this map “The town”']);
});
