// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backOf, blockLinks, bothOf, incomingFields, isLinkField, linesOf, linkedFrom, mirrored, otherSides, placedFrom, pointsAt, pointsAway, referrers, renameIn, withFromRows, withLinkMentions, tickPrefix, namedBy } from './entry-links.ts';
import { DESCRIPTION, FROM, ITEM_FIELDS, CLASS_FIELDS, COMMON_FIELDS, LEADS_TO, MADE_FROM, UPGRADES_TO, fieldsOf, linkItems } from './fields.ts';
import type { Block, Entry, EntryContent, FieldDef, Page } from '../data/pages/types.ts';

const entry = (name: string, sections: Record<string, string> = {}): EntryContent =>
  ({ name, categories: {}, sections: Object.entries(sections).map(([label, text]) => ({ label, text })) });

test("today's links keep their other sides without touching Set up", () => {
  const made = ITEM_FIELDS.find((f) => f.key === MADE_FROM)!;
  assert.equal(backOf(made), 'Used to make');
  assert.equal(backOf(ITEM_FIELDS.find((f) => f.key === UPGRADES_TO)!), 'Upgrades from');
  assert.equal(backOf(CLASS_FIELDS.find((f) => f.key === LEADS_TO)!), 'Comes from');
  // Relationships has no other side (yet), and only links fields can have one.
  assert.equal(backOf(COMMON_FIELDS.find((f) => f.key === 'Relationships')!), undefined);
  assert.equal(backOf({ key: MADE_FROM, kind: 'list' }), undefined);
  // A builder's own name wins; a blank one falls back.
  assert.equal(backOf({ ...made, back: 'Goes into' }), 'Goes into');
  assert.equal(backOf({ ...made, back: '  ' }), 'Used to make');
});

test('a links field points at its own Block unless it names another', () => {
  assert.ok(pointsAt({}, 'items', 'items'));
  assert.ok(pointsAt({ to: 'places' }, 'places', 'items'));
  assert.ok(!pointsAt({ to: 'places' }, 'items', 'items'));
});

test('the other side is worked out by name, whatever the case, never the entry itself', () => {
  const all = [entry('Iron Sword', { [MADE_FROM]: 'iron ore: 3\nOak Log' }), entry('Iron Ore', { [MADE_FROM]: 'Iron Ore' })];
  assert.deepEqual(linkedFrom('Iron Ore', all, MADE_FROM), [{ name: 'Iron Sword', note: '3' }]);
  assert.deepEqual(linkedFrom('  ', all, MADE_FROM), []);
});

test('every other side an entry shows, in field order, empty ones left out', () => {
  const fields: FieldDef[] = [
    { key: 'Relationships', label: 'Relationships', kind: 'links' },
    { key: UPGRADES_TO, label: 'Upgrades to', kind: 'links' },
    { key: MADE_FROM, label: 'Made from', kind: 'links' },
    { key: 'Found in', label: 'Found in', kind: 'links', back: 'Has' },
  ];
  const all = [
    entry('Iron Sword', { [MADE_FROM]: 'Iron Ore: 3', [UPGRADES_TO]: 'Steel Sword' }),
    entry('Steel Sword', { [MADE_FROM]: 'Iron Ore: 5\nCoal' }),
  ];
  assert.deepEqual(otherSides('Iron Ore', all, fields), [{ key: MADE_FROM, label: 'Used to make', items: [{ name: 'Iron Sword', note: '3' }, { name: 'Steel Sword', note: '5' }] }]);
  assert.deepEqual(otherSides('Steel Sword', all, fields), [{ key: UPGRADES_TO, label: 'Upgrades from', items: [{ name: 'Iron Sword', note: '' }] }]);
  // A field the Block works out its own way is left out.
  assert.deepEqual(otherSides('Steel Sword', all, fields, undefined, [UPGRADES_TO]), []);
  assert.equal(linesOf([{ name: 'Iron Sword', note: '3' }, { name: 'Coal', note: '' }]), 'Iron Sword: 3\nCoal');
});

test('Relationships go both ways by default; a mirrored name comes without its note', () => {
  const rel: FieldDef = { key: 'Relationships', label: 'Relationships', kind: 'links' };
  assert.ok(bothOf(rel));
  assert.ok(!bothOf({ ...rel, both: false }));
  assert.ok(!bothOf({ ...rel, to: 'places' }, 'units'), 'never to another Block');
  assert.ok(bothOf({ key: 'Family', kind: 'links', both: true }));
  const all = [entry('Ash', { Relationships: 'Bob: Brother\nCai: Friend' }), entry('Bob', { Relationships: 'Cai' })];
  assert.deepEqual(mirrored('Bob', 'Cai', all, 'Relationships'), [{ name: 'Ash', note: '' }]);
  assert.deepEqual(mirrored('Bob', 'ash: Sister', all, 'Relationships'), [], 'already listed');
});

const e = (id: string, name: string, sections: Record<string, string> = {}, extra: Partial<Entry> = {}): Entry =>
  ({ id, ...entry(name, sections), ...extra });
const blk = (id: string, type: Block['type'], title: string, entries: Entry[], fields?: FieldDef[]): Block => ({ id, type, title, icon: 'Box', entries, fields });
const pg = (id: string, title: string, tint: Page['tint'], blocks: Block[]): Page => ({ id, title, short: title, icon: 'Box', tint, blurb: '', blocks });

const WHERE: FieldDef = { key: 'Where to get it', label: 'Where to get it', kind: 'links', to: 'places', back: 'Items here' };
const pages = [
  pg('items', 'Items', 'sun', [blk('items', 'items', 'Items', [
    e('fire-gem', 'Fire Gem', { 'Where to get it': 'Nemea Cavern: in a chest\nNowhere Town' }),
    e('ice-gem', 'Ice Gem', { 'Where to get it': 'nemea cavern' }),
    e('secret', 'Secret Blade', { 'Where to get it': 'Nemea Cavern' }, { spoiler: true }),
  ], [WHERE])]),
  pg('world', 'World', 'teal', [blk('places', 'collection', 'Places', [e('nemea', 'Nemea Cavern', {}, { routes: ['leda'] }), e('hidden', 'Hidden Vale', {}, { spoiler: true })])]),
];
const href = (p: Page, b: Block, x: Entry) => `/g/test/${p.id}/${x.id}`;

test('links across Blocks: the entries a field points at, and the other side worked out there', () => {
  const onItems = blockLinks(pages, pages[0], href);
  assert.deepEqual(onItems.targets, { places: { title: 'Places', tint: 'teal', type: 'collection', rows: [{ name: 'Nemea Cavern', id: 'nemea', href: '/g/test/world/nemea', routes: ['leda'] }] } }, 'spoiler places left out');
  assert.deepEqual(onItems.incoming, {});
  const onWorld = blockLinks(pages, pages[1], href);
  assert.deepEqual(onWorld.targets, {});
  assert.deepEqual(onWorld.incoming.places, [{
    key: 'items.Where to get it', label: 'Items here', where: 'Items', tint: 'sun', tick: 'got:items.',
    byName: { 'nemea cavern': [{ name: 'Fire Gem', id: 'fire-gem', href: '/g/test/items/fire-gem', note: 'in a chest' }, { name: 'Ice Gem', id: 'ice-gem', href: '/g/test/items/ice-gem', note: '' }] },
  }], 'spoiler items stay out, names match whatever their case, a name that is no place is skipped');
});

test("a map's places get typed links first in What's here, without doubles", () => {
  const map = { ...pages[1], blocks: [{ ...pages[1].blocks[0], look: 'map' as const }] };
  const links = blockLinks(pages, map, href);
  const found = { 'nemea cavern': [{ name: 'Ice Gem', where: 'Items', href: '/g/test/items/ice-gem' }, { name: 'Ash', where: 'Units', href: '/g/test/units/ash' }] };
  assert.deepEqual(withLinkMentions(found, links, map)['nemea cavern'].map((m) => m.name), ['Fire Gem', 'Ice Gem', 'Ash']);
  assert.deepEqual(withLinkMentions(found, links, pages[1]), found, 'not a map: unchanged');
});

test("Set up lists the other sides a Block gets from elsewhere", () => {
  const blocks = pages.flatMap((p) => p.blocks.map((b) => ({ ...b, page: p })));
  assert.deepEqual(incomingFields(blocks, 'places'), [{ key: 'items.Where to get it', label: 'Items here', field: 'Where to get it', where: 'Items', ticks: true }]);
  assert.deepEqual(incomingFields(blocks, 'items'), []);
});

test('a place can point at a Block: one link, under the name with a pin', () => {
  const loc: FieldDef = { key: 'Location', label: 'Location', kind: 'place' };
  assert.ok(!isLinkField(loc), 'just words until it points somewhere');
  assert.ok(isLinkField({ ...loc, to: 'places' }));
  assert.ok(pointsAway({ ...loc, to: 'places' }, 'units'));
  assert.equal(backOf({ ...loc, to: 'places' }), undefined, 'no other side until named');
  assert.equal(backOf({ ...loc, to: 'places', back: 'People here' }), 'People here');
  const units = blk('units', 'characters', 'Units', [e('ash', 'Ash', { Location: 'Nemea Cavern' })], [{ ...loc, to: 'places', back: 'People here' }]);
  const game = [pg('units', 'Units', 'berry', [units]), pages[1]];
  assert.deepEqual(blockLinks(game, game[1], href).incoming.places?.map((x) => Object.keys(x.byName)), [['nemea cavern']]);
});

test('Set up places other sides among the fields, and the cards read where', () => {
  const raw: FieldDef[] = [
    { key: 'Type', label: 'Type', kind: 'tag' },
    { key: FROM + 'items.Where', label: 'Items here', kind: 'links' },
    { key: DESCRIPTION, label: 'About', kind: 'longtext' },
    { key: 'Chests', label: 'Chests', kind: 'list', off: true },
    { key: FROM + 'foes.Where', label: 'Foes here', kind: 'links', off: true },
    { key: FROM + 'gone.Field', label: 'Old', kind: 'links' },
  ];
  // A tag isn't in the body, and an off field doesn't count: after nothing, then after About.
  assert.deepEqual(placedFrom(raw), { 'items.Where': { after: null, off: false }, 'foes.Where': { after: DESCRIPTION, off: true }, 'gone.Field': { after: DESCRIPTION, off: false } });
  assert.deepEqual(fieldsOf({ fields: raw }).map((f) => f.key), ['Type', DESCRIPTION, 'Chests'], 'rows are not fields');
  const own = fieldsOf({ fields: raw });
  const incoming = [{ key: 'items.Where', label: 'Items here' }, { key: 'foes.Where', label: 'Foes here' }, { key: 'npcs.Home', label: 'People here' }];
  assert.deepEqual(withFromRows(own, raw, incoming).map((f) => f.key), ['Type', FROM + 'items.Where', DESCRIPTION, 'Chests', FROM + 'foes.Where', FROM + 'npcs.Home'],
    'kept where they were, the stale one dropped, the new one at the end');
});

test('a rename finds the entries linking to the old name and changes just that name', () => {
  const found = referrers(pages, 'places', 'NEMEA CAVERN');
  assert.deepEqual(found.map((r) => r.entry.name), ['Fire Gem', 'Ice Gem', 'Secret Blade']);
  assert.deepEqual(referrers(pages, 'places', 'Nemea Cavern', { block: 'items', entry: 'ice-gem' }).map((r) => r.entry.name), ['Fire Gem', 'Secret Blade']);
  const nl = String.fromCharCode(10);
  assert.equal(renameIn(['Nemea Cavern: in a chest', 'nemea cavern', 'Nowhere Town: Nemea Cavern'].join(nl), 'Nemea Cavern', 'Nemea Caves'),
    ['Nemea Caves: in a chest', 'Nemea Caves', 'Nowhere Town: Nemea Cavern'].join(nl));
});

test('a time (Time of arrival) can point at a Block, a Timeline\'s chapters, like a place', () => {
  const when: FieldDef = { key: 'Time of arrival', label: 'Time of arrival', kind: 'when', to: 'story' };
  assert.equal(isLinkField(when), true);
  assert.equal(pointsAway(when, 'units'), true);
  assert.equal(backOf({ ...when, back: 'Arrive here' }, 'units'), 'Arrive here');
  assert.equal(isLinkField({ ...when, to: undefined }), false, 'just words until it points somewhere');
});

test("a Block's ticks: Recruited where people join, Got it on Items, a Checklist's own, none elsewhere", () => {
  const recruit: FieldDef = { key: 'Recruit', label: 'How to recruit', kind: 'longtext' };
  assert.equal(tickPrefix(blk('cast', 'characters', 'Cast', [], [recruit])), 'recruited:cast.');
  assert.equal(tickPrefix(blk('cast', 'characters', 'Cast', [], [{ ...recruit, off: true }, WHERE])), undefined, 'nobody to recruit');
  assert.equal(tickPrefix(blk('items', 'items', 'Items', [])), 'got:items.');
  assert.equal(tickPrefix(blk('todo', 'checklist', 'To do', [])), 'todo.');
  assert.equal(tickPrefix(blk('places', 'collection', 'Places', [])), undefined);
});

test('a how-many written on the name still links, both ways, and stays through a rename', () => {
  assert.deepEqual(linkItems('Lantern ×2\nLogs × 3: any kind\nMega Man X4\nTable (any)\nIron Ore: 3'), [
    { name: 'Lantern', note: '× 2' }, { name: 'Logs', note: '× 3, any kind' }, { name: 'Mega Man X4', note: '' }, { name: 'Table (any)', note: '' }, { name: 'Iron Ore', note: '3' }]);
  assert.deepEqual(linkedFrom('lantern', [entry('Camp', { Needs: 'Lantern ×2' })], 'Needs'), [{ name: 'Camp', note: '× 2' }]);
  // What the form writes back reads the same.
  assert.deepEqual(linkItems(linesOf(linkItems('Lantern ×2'))), [{ name: 'Lantern', note: '× 2' }]);
  assert.equal(renameIn('Lantern ×2\nLogs × 3: any kind\nLanterns', 'lantern', 'Old Lantern'), 'Old Lantern ×2\nLogs × 3: any kind\nLanterns');
  assert.equal(renameIn('Logs × 3: any kind', 'Logs', 'Log'), 'Log × 3: any kind');
});

test('a part written "(any)" names the plain entry, unless there is one called that', () => {
  const has = (...names: string[]) => (n: string) => names.includes(n);
  assert.equal(namedBy('Tall grass (any)', has('tall grass')), 'tall grass');
  assert.equal(namedBy('Tall grass (any)', has('tall grass', 'tall grass (any)')), 'tall grass (any)');
  assert.equal(namedBy(' Tall Grass ', has('tall grass')), 'tall grass');
  assert.equal(namedBy('Table (any)', has('tall grass')), undefined);
  assert.equal(namedBy('Table (large)', has('table')), undefined, 'one kind of it is not any of it');
});

test("a tag shows another Block's entries with the same value", () => {
  const of = (name: string, categories: Record<string, string>, more: Partial<Entry> = {}) => ({ id: name.toLowerCase(), name, categories, sections: [], ...more }) as Entry;
  const likes: FieldDef = { key: 'Likes', label: 'Likes', kind: 'tag', many: true, shows: { block: 'gear', tag: 'Counts as' } };
  const counts: FieldDef = { key: 'Counts as', label: 'Counts as', kind: 'tag', many: true };
  const make = (l: FieldDef, c: FieldDef) => [
    { id: 'cast', title: 'Cast', tint: 'sky', blocks: [{ id: 'cast', type: 'characters', title: 'Cast', fields: [l], entries: [of('Ember', { Likes: 'Soft stuff\nToys' })] }] },
    { id: 'gear', title: 'Gear', tint: 'sun', blocks: [{ id: 'gear', type: 'items', title: 'Gear', fields: [c], entries: [
      of('Rock', { 'Counts as': 'Hard stuff' }), of('Pillow', { 'Counts as': 'soft stuff\nHard stuff' }), of('Secret', { 'Counts as': 'Toys' }, { spoiler: true })] }] },
  ] as unknown as Page[];
  const links = (l: FieldDef, c = counts) => { const g = make(l, c); return blockLinks(g, g[0], (p, b, e) => `/${p.id}/${b.id}.${e.id}`); };
  const got = links(likes);
  // Only values someone here has, whatever the case; a spoiler never shows.
  assert.deepEqual(got.tagged, { 'cast.Likes': { to: 'gear', byValue: { 'soft stuff': [1] } } });
  assert.equal(got.targets.gear.rows[1].name, 'Pillow');
  // Not set, a tag that's gone, switched off or a spoiler: nothing, and no list sent for it.
  for (const x of [links({ ...likes, shows: undefined }), links({ ...likes, shows: { block: 'gear', tag: 'Gone' } }), links({ ...likes, shows: { block: 'gone', tag: 'x' } }),
    links({ ...likes, off: true }), links(likes, { ...counts, spoiler: true }), links(likes, { ...counts, off: true })]) {
    assert.equal(x.tagged, undefined);
    assert.deepEqual(x.targets, {});
  }
});

test('a time in a line is not where its name ends', () => {
  assert.deepEqual(linkItems('Opens at 5:00\nShop: from 5:00\nNight market, from 5:00: fish\nLevel:30\nIron Ore: 3'), [
    { name: 'Opens at 5:00', note: '' }, { name: 'Shop', note: 'from 5:00' }, { name: 'Night market, from 5:00', note: 'fish' }, { name: 'Level', note: '30' }, { name: 'Iron Ore', note: '3' }]);
  assert.equal(linesOf(linkItems('Opens at 5:00\nShop: from 5:00')), 'Opens at 5:00\nShop: from 5:00', 'the form writes back what it read');
  assert.equal(renameIn('Night market, from 5:00: fish', 'Night market, from 5:00', 'Fish stall'), 'Fish stall: fish');
});
