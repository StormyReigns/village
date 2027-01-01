// Checks Map in Add Block, several maps in one Block, a player's pin on one of them, and gear of a slot that's gone
// (20270129000000_more_maps.sql), on an in-memory Postgres with the same Supabase-like stubs as powers-check.mjs: nothing that was there
// moves, the map checks that moved still refuse what they refused, and nobody gets around a limit by a direct write.
// Usage: node supabase/tests/more-maps-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270129000000_more_maps.sql', read = (f) => readFileSync(join(dir, f), 'utf8');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, G, X, V] = [1, 2, 3, 4, 5].map(id);
const q = async (text) => (await db.query(text)).rows, one = async (text) => (await q(text))[0];
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  const r = await tx.query(text); return Object.assign(r.rows, { changed: r.affectedRows ?? 0 });
});
const refused = async (who, text, m, why) => { const r = await as(who, text).catch((e) => e.message); is(typeof r === 'string' && why.test(r), m, r); };
const nothing = async (who, text, m) => { const r = await as(who, text).catch((e) => e.message); is(typeof r === 'string' ? /permission denied|row-level security/.test(r) : !r.changed, m, r); };
const s = (v) => `'${(typeof v === 'string' ? v : JSON.stringify(v)).replaceAll("'", "''")}'`, j = (v) => `${s(v)}::jsonb`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A and B play, G moderates "world", X has just started "other", V looks after the village.
await db.exec(`insert into auth.users (id) values ${[A, B, G, X, V].map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '90 days';
  insert into public.games (id, title, status, preset) values ('world', 'World', 'live', 'tactics-rpg'), ('other', 'Other', 'draft', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${G}', 'world'), ('${X}', 'other'), ('${V}', null);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('world', 'land', 'Land', 'Land', 0);`);
const pic = (who, n = 9) => `world/${who}/${id(n)}.webp`;
const FIRST = { picture: pic(G), w: 1000, h: 800, credit: 'Ours', labels: [{ id: 'l-1', text: 'North', x: 10, y: 10, size: 'm' }], zones: [{ id: 'z-1', name: 'Bay', points: [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 9, y: 9 }] }], pinStyle: { size: 'l' } };
await db.exec(`insert into public.game_blocks (game_id, block_key, page_key, type, look, title, map) values
    ('world', 'places', 'land', 'collection', 'map', 'Places', ${j(FIRST)}), ('world', 'bare', 'land', 'collection', 'map', 'Bare', null), ('world', 'units', 'land', 'characters', null, 'Units', null),
    ('world', 'things', 'land', 'items', null, 'Things', null), ('world', 'team', 'land', 'planner', null, 'Team', null);
  update public.game_blocks set plan_setup = '{"roster":"units","size":4,"slots":[{"key":"arms","label":"Arms","from":"things","count":2},{"key":"ring","label":"Ring","from":"things"}]}' where block_key = 'team';`);

const draft = async (who, over) => { const d = { block_key: 'places', kind: 'opinion', title: 'A change', content: {}, action: 'edit', card_id: null, base_revision_id: null, ...over };
  return (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action, card_id, base_revision_id) values ('world', ${s(d.block_key)}, ${s(d.kind)}, ${s(d.title)}, ${j(d.content)}, '${who}', ${s(d.action)},
    ${d.card_id ? s(d.card_id) : 'null'}, ${d.base_revision_id ?? 'null'}) returning id`))[0].id; };
const ship = (d) => as(G, `select public.ship_draft('${d}')`);
const entry = async (block, name, more = {}) => { const d = await draft(A, { block_key: block, kind: 'fact', title: name, content: { name, sections: [], categories: {}, ...more } }); await ship(d); return (await one(`select card_id c from public.drafts where id = '${d}'`)).c; };
const edit = async (card, more) => { const r = await one(`select p.revision_id r, v.content c, k.block_key b from public.card_pointers p join public.card_revisions v on v.id = p.revision_id join public.cards k on k.id = p.card_id where p.card_id = '${card}' and p.channel = 'stable'`);
  const d = await draft(A, { block_key: r.b, kind: 'fact', title: r.c.name, content: { ...r.c, ...more }, card_id: card, base_revision_id: r.r }); await ship(d); };
const block = (k = 'places') => one(`select map, maps, look, type, filters, title from public.game_blocks where game_id = 'world' and block_key = '${k}'`);

// Before: a place with a pin, a player's pins, and a party in two slots.
const town = await entry('places', 'Town', { spot: { x: 20, y: 30 } });
const [ann, sword, bow, band] = [await entry('units', 'Ann'), await entry('things', 'Sword'), await entry('things', 'Bow'), await entry('things', 'Band')];
const pins = (list) => `select public.save_my_map('world', ${j({ pins: list })})`, mineOf = async (who = A) => (await one(`select layout l from public.player_maps where profile_id = '${who}' and game_id = 'world'`))?.l;
await as(A, pins([{ x: 1, y: 2, note: 'Home', on: 'places' }]));
const party = (gear, more = {}) => `select public.save_party_plan('world', 'team', '', ${j({ party: [{ card: ann, ...(gear ? { gear } : {}), ...more }] })})`, partyOf = async () => (await one(`select plan p from public.party_plans where profile_id = '${A}'`)).p.party;
await as(A, party([{ slot: 'arms', cards: [sword, bow] }, { slot: 'ring', cards: [band] }]));
const was = { blocks: await q('select * from public.game_blocks order by block_key'), cards: await q('select content from public.card_revisions order by id'), layout: await mineOf(), party: await partyOf() };
const defs = async () => Object.fromEntries((await q(`select proname n, pg_get_functiondef(oid) d from pg_proc where proname in ('ship_setup', 'ship_structure', 'save_my_map', 'save_party_plan', 'clean_map')`)).map((r) => [r.n, r.d]));
const before = await defs();

// Running it ------------------------------------------------------------------------------------------------------------
const truths = (r) => Object.keys(r).length === 12 && Object.values(r).every((v) => v === true), win = (t) => t.replace(/\r?\n/g, '\r\n'), go = async (t = read(mine)) => (await db.exec(t)).at(-1).rows[0];
{ const r = await go(); is(truths(r), 'it runs, and its readout is all true', r); }
const now = await defs();
is(same((await q('select * from public.game_blocks order by block_key')).map(({ maps, ...r }) => r), was.blocks) && same(await q('select content from public.card_revisions order by id'), was.cards) && same(await mineOf(), was.layout) && same(await partyOf(), was.party),
  'no Block, entry, player’s pin or party changed');
const gone = (n) => { const have = new Set(now[n].split('\n')); return before[n].split('\n').filter((l) => !have.has(l)).length; };
is(gone('ship_structure') === 3 && gone('save_my_map') === 0 && gone('save_party_plan') === 8, 'only the lines it means to change changed', ['ship_structure', 'save_my_map', 'save_party_plan'].map(gone));
const flat = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.replace(/\r/g, '')]));
{ const r = await go(win(read(mine))); is(truths(r) && same(flat(await defs()), flat(now)), 'again, with Windows line endings: all true, and nothing changes', r); }
// Older files run again put the old functions back, themselves pasted from Windows.
for (const f of ['zone_points', 'setup_defaults', 'delete_blocks', 'map_overlay', 'planner_builds']) await db.exec(win(read(files.find((x) => x.includes(f)))));
{ const r = await go(); is(truths(r) && same(flat(await defs()), flat(now)), 'after older files run again, it puts its lines back', r); }
// A rule in the map part that it doesn't know: it stops, and nothing at all changes.
await db.exec(read(files.find((x) => x.includes('zone_points')))); await db.exec(read(files.find((x) => x.includes('setup_defaults'))));
await db.exec((await defs()).ship_setup.replace('has 60 zones at most', 'has 61 zones at most'));
{ const odd = await defs(); let said = ''; try { await db.exec(read(mine)); } catch (e) { said = e.message; await db.exec('rollback'); } is(/isn't as expected/.test(said) && same(await defs(), odd), 'a map part it doesn’t know: it stops, and nothing changed', said); }
await db.exec(read(files.find((x) => x.includes('zone_points')))); await db.exec(read(files.find((x) => x.includes('setup_defaults')))); await go();

// Nobody gets in from the side -------------------------------------------------------------------------------------------
for (const who of [null, A, G]) for (const f of [`clean_map('world', '${G}', '{}')`, 'ship_setup(d) from public.drafts d', 'ship_structure(d) from public.drafts d'])
  await refused(who, `select public.${f}`, `${who ? (who === G ? 'a moderator' : 'a player') : 'signed out'} can’t call ${f.split('(')[0]}`, /permission denied/);
const CAVE = { id: 'm-cave', name: 'The cave', picture: pic(G, 8), w: 500, h: 500 };
for (const [who, name] of [[null, 'signed out'], [A, 'a player'], [X, 'another game’s starter']]) {
  await nothing(who, `update public.game_blocks set maps = ${j([CAVE])} where game_id = 'world' and block_key = 'places'`, `${name} can’t write maps directly`);
  await nothing(who, `insert into public.game_blocks (game_id, block_key, page_key, type, look, title, map, maps) values ('world', 'x', 'land', 'collection', 'map', 'X', ${j(FIRST)}, ${j([CAVE])})`, '  nor add a Block with them');
}
await refused(null, pins([]).replace('[]', '[]'), 'signed out, nobody saves pins', /permission denied/);
await refused(null, party(null), '  nor a party', /permission denied/);

// A suggested map ---------------------------------------------------------------------------------------------------------
const map = (who, mapId, value, beforeMap = null, over = {}) => draft(who, { action: 'setup', content: { name: 'A map', setup: { map: value, ...(mapId === undefined ? {} : { mapId }) }, before: { map: beforeMap } }, ...over });
const no = async (d, m, why) => refused(G, `select public.ship_draft('${d}')`, m, why);
const cave = { name: '  The   cave ', picture: pic(A), w: 600.4, h: 400, crop: { x: 10, y: 0, w: 50, h: 100 }, labels: [{ id: 'l-1', text: 'In', x: 200, y: 5, size: 'huge', color: 'red' }], zones: [{ id: 'z-9', name: 'Pit', points: [{ x: 1, y: 1 }, { x: 2, y: 1 }] }], junk: 'x' };
const d1 = await map(A, 'm-cave', cave);
is((await block()).maps === null, 'a suggestion changes nothing by itself');
await refused(A, `select public.ship_draft('${d1}')`, 'its author can’t publish it', /moderators/);
await refused(X, `select public.ship_draft('${d1}')`, 'nor another game’s moderator', /moderators/);
await ship(d1);
{ const b = await block(); is(same(b.map, was.blocks.find((x) => x.block_key === 'places').map), 'publishing it leaves the first map exactly as it was');
  is(b.maps?.length === 1 && b.maps[0].id === 'm-cave' && b.maps[0].name === 'The cave' && b.maps[0].w === 600 && same(b.maps[0].crop, { h: 100, w: 50, x: 10, y: 0 }) && b.maps[0].labels[0].x === 100 && b.maps[0].labels[0].size === 'm' && !b.maps[0].zones && !('junk' in b.maps[0]),
    'the new one is there, checked and rebuilt like the first', b.maps); }
await no(await map(A, 'm-two', { ...cave, name: '  ' }), 'one without a name is refused', /needs a name/);
await no(await map(A, 'M bad', cave), '  and an id that isn’t one', /isn't one of the Block's maps/);
await no(await map(A, null, cave), '  and an empty id', /isn't one of the Block's maps/);
await no(await map(A, 'm-two', { ...cave, picture: pic(B) }), '  and someone else’s picture', /uploaded by someone else/);
await no(await map(A, 'm-two', { ...cave, picture: 'https://x.test/a.png' }), '  and a picture that isn’t ours', /isn't one of ours/);
await no(await map(A, 'm-two', { ...cave, straight: { picture: pic(B), w: 5, h: 5, corners: [] } }), '  and a straightened copy that isn’t theirs', /straightened map was uploaded/);
await no(await map(A, 'm-two', { ...cave, labels: [{ id: 'l', text: 'a', x: 1, y: 1 }, { id: 'l', text: 'b', x: 1, y: 1 }] }), '  and two labels with one id', /same id/);
await no(await map(A, 'm-cave', cave), 'a new map whose id was taken meanwhile is refused', /changed since/);
await no(await map(A, 'm-two', cave, null, { block_key: 'bare' }), 'a second map before the first is refused', /first map/);
await no(await map(A, 'm-two', cave, null, { block_key: 'units' }), 'a Block that isn’t a map has none', /has no map/);
await no(await map(A, 'm-gone', null), 'taking out a map that isn’t there is refused', /any more/);
await no(await map(A, undefined, null, (await block()).map), 'the first map can’t be taken out', /isn't one of ours/);

// Changing one of them, and the first, as it was before.
await ship(await map(A, 'm-two', { ...cave, name: 'Two' }));
await ship(await map(A, 'm-cave', { ...cave, name: 'Deep cave' }, (await block()).maps[0]));
{ const b = await block(); is(b.maps.map((x) => x.name).join() === 'Deep cave,Two' && b.maps[0].id === 'm-cave', 'a changed map keeps its place and its id', b.maps); }
await no(await map(A, 'm-cave', cave, { ...CAVE }), 'a change from an older copy is refused', /changed since/);
await ship(await map(G, undefined, { ...FIRST, credit: 'New' }, (await block()).map));
{ const b = await block(); const { name, ...rest } = b.map; is(name === undefined && rest.credit === 'New' && rest.labels.length === 1 && rest.zones.length === 1 && rest.pinStyle.size === 'l' && b.maps.length === 2, 'the first map is suggested and published as before, without an id or a name', b.map); }
await ship(await map(G, undefined, { ...FIRST, name: 'Overworld' }, (await block()).map));
is((await block()).map.name === 'Overworld', 'and it can have a name');

// Places on them -----------------------------------------------------------------------------------------------------------
await edit(town, { spot: { x: 5, y: 6, map: 'm-cave' } });
const out = async (key) => map(A, key, null, (await block()).maps.find((x) => x.id === key));
await no(await out('m-cave'), 'a map with a place on it can’t be taken out', /Deep cave has places on it/);
await refused(G, `update public.game_blocks set maps = ${j([(await block()).maps[1]])} where game_id = 'world' and block_key = 'places'`, '  nor by a moderator’s direct write', /has places on it/);
await refused(G, `update public.game_blocks set maps = null where game_id = 'world' and block_key = 'places'`, '  nor all of them at once', /has places on it/);
await refused(G, `update public.game_blocks set map = null where game_id = 'world' and block_key = 'places'`, 'nor the first while there are others', /first map/);
await ship(await out('m-two'));
is((await block()).maps.length === 1, 'an empty one can');
await edit(town, { spot: { x: 20, y: 30 } });
await ship(await out('m-cave'));
is((await block()).maps === null, 'and one whose places moved away; the last one leaves none');

// A moderator's own writes meet the same limits.
const put = (v) => `update public.game_blocks set maps = ${j(v)} where game_id = 'world' and block_key = 'places'`, many = (n, more = {}) => Array.from({ length: n }, (_, i) => ({ ...CAVE, id: `m-${i}`, ...more }));
await as(G, put(many(7))); is((await block()).maps.length === 7, 'seven more maps are fine');
await refused(G, put(many(8)), 'eight aren’t', /8 maps at most/);
await no(await map(A, 'm-nine', cave), '  nor a suggested eighth', /8 maps at most/);
await refused(G, put(many(2, { id: 'm-x' })), 'nor two with one id', /same id/);
await refused(G, put(many(1, { name: '' })), 'nor one without a name', /needs an id, a name/);
await refused(G, put(many(1, { picture: 7 })), 'nor one without a picture', /needs an id, a name/);
await refused(G, put({ a: 1 }), 'nor something else', /aren't maps/);
await refused(G, put(many(3, { credit: 'x'.repeat(140000) })), 'nor more than 400 KB', /too big together/);
await as(G, put([])); is((await block()).maps === null, 'an empty list is none');
const own = (maps) => `insert into public.game_blocks (game_id, block_key, type, look, title, map, maps) values ('other', 'm', 'collection', 'map', 'M', ${maps ? j(FIRST) : 'null'}, ${j(maps ?? [CAVE])})`;
await refused(X, own(null), 'a new game’s starter meets them in their own game too: no first map', /first map/);
await refused(X, own(many(8)), '  and too many', /8 maps at most/);
await as(X, own([CAVE])); is((await q(`select 1 from public.game_blocks where game_id = 'other' and maps is not null`)).length === 1, '  and may have one there');

// Map in Add Block ----------------------------------------------------------------------------------------------------------
const add = (who, b, over = {}) => draft(who, { block_key: 'caves', action: 'add_block', content: { name: 'x', pageKey: 'land', block: { title: 'Caves', icon: 'MapPin', ...b } }, ...over });
const a1 = await add(A, { type: 'collection', look: 'map', filters: ['Region', 'Group'] });
await refused(A, `select public.ship_draft('${a1}')`, 'a suggested Map isn’t its author’s to publish', /moderators/);
await ship(a1);
{ const b = await block('caves'); is(b?.type === 'collection' && b.look === 'map' && b.filters.join() === 'Region,Group' && b.map === null, 'a moderator publishes it: a second map Block, with no picture yet', b); }
await ship(await map(A, undefined, { ...cave, name: undefined }, null, { block_key: 'caves' }));
is((await block('caves')).map?.w === 600, '  and it takes a suggested picture');
await no(await add(A, { type: 'collection' }), 'a Collection that isn’t a Map is still refused', /can't be added/);
await no(await add(A, { type: 'collection', look: 'table' }), '  with another look too', /can't be added/);
await ship(await add(A, { type: 'items', look: 'map' }, { block_key: 'odd' }));
is((await block('odd')).look === null, 'another type never gets a look this way');

// A player's own pins ---------------------------------------------------------------------------------------------------------
await as(A, pins([{ x: 1, y: 2, note: 'Home', on: 'places' }, { x: 3, y: 4, card: town, on: 'places', map: 'm-cave', junk: 1 }]));
is(same(await mineOf(), { pins: [{ x: 1, y: 2, on: 'places', note: 'Home' }, { x: 3, y: 4, on: 'places', map: 'm-cave', card: town }] }), 'a pin keeps which map it’s on, one without is on the first, and nothing else gets in', await mineOf());
await refused(A, pins([{ x: 1, y: 2, note: 'a', on: 'places', map: 'No!' }]), 'a map that isn’t a key is refused', /isn't on a map/);
await refused(A, pins([{ x: 1, y: 2, note: 'a', on: 'places', map: null }]), '  and an empty one', /isn't on a map/);
await as(A, pins([{ x: 1, y: 2, note: 'a', map: 'm-cave' }]));
is(!('map' in (await mineOf()).pins[0]), 'on My map’s own grid there’s no map to be on');

// Gear of a slot that's gone ------------------------------------------------------------------------------------------------------
const all = [{ slot: 'arms', cards: [sword, bow] }, { slot: 'ring', cards: [band] }];
const slots = (v) => db.exec(`update public.game_blocks set plan_setup = ${v === null ? `plan_setup - 'slots'` : `plan_setup || ${j({ slots: v })}`} where game_id = 'world' and block_key = 'team'`);
const ARMS = { key: 'arms', label: 'Arms', from: 'things', count: 2 };
await slots([ARMS]);
await as(A, party(all)); is(same((await partyOf())[0].gear, all), 'a slot is taken out: the party still saves, its gear kept as it was', await partyOf());
await slots(null);
await as(A, party(all)); is(same((await partyOf())[0].gear, all), '  and with no slots left at all', await partyOf());
await refused(A, party([...all, { slot: 'gone', cards: [sword] }]), 'a made-up slot is refused', /doesn't fit/);
await refused(A, party([all[0], { slot: 'ring', cards: [band, bow] }]), '  and something new in a slot that’s gone', /doesn't fit/);
await refused(A, party([all[0], { slot: 'ring', cards: [bow] }]), '  or something else in it', /doesn't fit/);
await refused(A, party([{ slot: 'ring', cards: band }]), '  or something that isn’t a list', /doesn't fit/);
const bea = await entry('units', 'Bea');
await refused(A, `select public.save_party_plan('world', 'team', '', ${j({ party: [{ card: ann, gear: all }, { card: bea, gear: [all[1]] }] })})`, '  another member can’t have it', /doesn't fit/);
await refused(A, `select public.save_party_plan('world', 'team', 'north', ${j({ party: [{ card: ann, gear: all }] })})`, '  nor the same one on another route', /doesn't fit/);
await refused(B, party(all), '  nor another player, who never saved it', /doesn't fit/);
is(same((await partyOf())[0].gear, all), '  and after all that the saved party is as it was', await partyOf());
await as(A, party([{ slot: 'arms', cards: [bow] }, all[1]])); is(same((await partyOf())[0].gear, [{ slot: 'arms', cards: [bow] }, all[1]]), 'it can shrink');
await refused(A, party(all), '  and then not grow back', /doesn't fit/);
await refused(A, party([{ slot: 'ring', cards: [band, band] }]), 'the same thing twice in it is refused', /doesn't fit/);
await refused(A, party([{ slot: 'ring', cards: [id(7)] }]), '  and something that isn’t in the game', /doesn't fit/);
await refused(A, party([{ slot: 'Gone slot!', cards: [sword] }]), '  and a slot that isn’t a key', /doesn't fit/);
await refused(A, party([{ cards: [sword] }]), '  and no slot', /doesn't fit/);
await refused(A, party([{ slot: 'ring', cards: Array(11).fill(band) }]), '  and more than 10', /doesn't fit/);
await slots([ARMS]);
await refused(A, party([{ slot: 'arms', cards: [sword, bow, band] }]), 'a slot that’s there still takes only its count', /doesn't fit/);
await refused(A, party([{ slot: 'arms', cards: [ann] }]), '  and only its own Block’s items', /doesn't fit/);

// And class steps while the Planner has no Classes Block.
await db.exec(`insert into public.game_blocks (game_id, block_key, page_key, type, title) values ('world', 'jobs', 'land', 'classes', 'Jobs')`);
const knight = await entry('jobs', 'Knight', { categories: { Tier: 'Beginner' } }), steps = [{ band: 'Beginner', card: knight, done: true }], classesFrom = (b) => db.exec(`update public.game_blocks set plan_setup = ${b ? `plan_setup || '{"classes":"${b}"}'` : "plan_setup - 'classes'"} where game_id = 'world' and block_key = 'team'`);
await classesFrom('jobs'); await as(A, party(null, { classes: steps }));
await classesFrom(null); await as(A, party(null, { classes: steps }));
is(same((await partyOf())[0].classes, steps), 'the Classes Block is unticked: the party still saves, its class steps kept', await partyOf());
await refused(A, party(null, { classes: [{ band: 'Made up', card: knight }] }), '  but not with a tier the class doesn’t have', /doesn't fit/);
await refused(A, party(null, { classes: [{ band: 'Beginner', card: id(7) }] }), '  nor a class that isn’t in the game', /doesn't fit/);
await classesFrom('jobs'); await refused(A, party(null, { classes: [{ band: 'Beginner', card: sword }] }), 'with one ticked, only its own classes', /doesn't fit/);

// How big a party can be: 100 members, in a Planner whose every slot takes ten.
{
  const many = await q(`insert into public.cards (game_id, block_key, slug) select 'world', b, b || '-x' || n from generate_series(1, 100) n, unnest(array['units', 'things']) b returning id, block_key`);
  const [units, things] = ['units', 'things'].map((b) => many.filter((c) => c.block_key === b).map((c) => c.id)), keys = Array.from({ length: 12 }, (_, i) => `s${i}`);
  await db.exec(`update public.game_blocks set plan_setup = ${j({ roster: 'units', size: 100, slots: keys.map((key) => ({ key, label: key, from: 'things', count: 10 })) })} where game_id = 'world' and block_key = 'team'`);
  const full = (slots, each) => `select public.save_party_plan('world', 'team', '', ${j({ party: units.map((card) => ({ card, gear: keys.slice(0, slots).map((slot) => ({ slot, cards: things.slice(0, each) })) })) })})`;
  const r = await as(B, full(5, 2)).catch((e) => e.message); is(typeof r !== 'string', 'a full party of 100, ten pieces of gear each, saves', r);
  const size = (await one(`select octet_length((plan -> 'party')::text) n from public.party_plans where profile_id = '${B}'`)).n; is(size < 100000, '  a third of the limit', size);
  await refused(B, full(12, 10), '  and one too big to be anyone’s is refused, in words', /too big to save/);
}
console.log(process.exitCode ? 'More maps: something failed.' : 'All more-maps checks passed.');
