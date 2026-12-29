// Checks My map (20270107000000_my_map.sql) and Pokopia's World Page (20270107100000_pokopia_world.sql) on an in-memory
// Postgres with the same Supabase-like stubs as powers-check.mjs: only the owner reads and writes a map, a link shows a shared
// one and nothing else, no label ever leaves its owner, and the setting is the moderators'.
// From "People, games, entries" on, it all runs on the functions as 20270108000000_map_overlay.sql leaves them, and "Over the community's
// map" checks what that one adds.
// Usage: node supabase/tests/my-map-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const read = (part) => readFileSync(join(process.argv[2], files.find((f) => f.includes(part))), 'utf8');
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const check = (yes, m, more = '') => (yes ? ok(m) : bad(`${m} ${more}`));

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const shipGame = async () => (await db.query(`select pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure) as d`)).rows[0].d;
let old;
for (const f of files) {
  if (f.includes('my_map')) old = await shipGame();
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}

// Running it ---------------------------------------------------------------------------------------------------------
const truths = (r, n) => Object.values(r).length === n && Object.values(r).every((v) => v === true);
const mine = read('my_map'), world = read('pokopia_world');
const now = await shipGame();
const gone = old.split('\n').filter((l) => !new Set(now.split('\n')).has(l));
check(gone.length === 1 && /not in \('title'/.test(gone[0]), 'only the line it means to change changed in ship_game', JSON.stringify(gone));
let readout = (await db.exec(mine.replace(/\r?\n/g, '\r\n'))).at(-1).rows[0];
check(truths(readout, 9), 'it runs twice, and its readout is all true', JSON.stringify(readout));
check((await shipGame()) === now, 'the second run changes nothing');
await db.exec(read('setup_defaults'));
check((await shipGame()) === now, 'the migration before it can run again and changes nothing');
await db.exec(read('page_names')); await db.exec(read('setup_defaults'));
readout = (await db.exec(mine)).at(-1).rows[0];
check(truths(readout, 9), 'after the older ones run again, it puts its lines back', JSON.stringify(readout));
const overlay = read('map_overlay');
for (const time of ['the overlay runs after it', 'and twice']) { readout = (await db.exec(overlay.replace(/\r?\n/g, '\r\n'))).at(-1).rows[0]; check(truths(readout, 7), `${time}, its readout all true`, JSON.stringify(readout)); }

// People, games, entries ---------------------------------------------------------------------------------------------
const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}');`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { const r = await as(uid, sql); ok(label); return r; } catch (e) { bad(`${label}: ${e.message}`); } };
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const start = async (who, title, short) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
const gid = await start(S, 'Hollow Spire', 'Spire'), other = await start(X, 'Other Tower', 'Tower');
const C1 = 'aaaaaaaa-0000-4000-8000-000000000001', C2 = 'aaaaaaaa-0000-4000-8000-000000000002', FAR = 'aaaaaaaa-0000-4000-8000-000000000003';
for (const g of [gid, other]) {
  await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${g}', 'land', 'Land', 'Land', 50);
    insert into public.game_blocks (game_id, block_key, page_key, type, look, title, position) values ('${g}', 'spots', 'land', 'collection', 'map', 'Spots', 0);`);
}
await db.exec(`insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'homes', 'land', 'items', 'Homes', 1), ('${other}', 'far-homes', 'land', 'items', 'Far homes', 1);
  insert into public.cards (id, game_id, block_key, slug, position) values ('${C1}', '${gid}', 'homes', 'mill', 0), ('${C2}', '${gid}', 'homes', 'barn', 1), ('${FAR}', '${other}', 'far-homes', 'inn', 0);`);
const rows = async () => JSON.stringify((await db.query('select id, game_id, profile_id, layout, shared from public.player_maps order by id')).rows);
const flags = async () => JSON.stringify((await db.query('select id, my_map from public.games order by id')).rows);
/** Refused, or no row reached; either way nothing changed. */
const stopped = async (uid, sql, label, word) => {
  const was = (await rows()) + (await flags()); let why = 'no row was theirs';
  try { const r = await as(uid, sql); if (r.affectedRows || r.rows.length) why = ''; } catch (e) { why = e.message; }
  check(why && (!word || word.test(why)) && (await rows()) + (await flags()) === was, `${label} (stopped)`, `"${why}"`);
};
const save = (pins, more = {}, g = gid) => `select public.save_my_map('${g}', ${q({ pins, ...more })}) as at`;
const share = (on, g = gid) => `select public.share_my_map('${g}', ${on}) as id`;
const open = (id) => `select public.shared_map('${id}') as m`;
const people = [[null, 'a visitor'], [P, 'a player'], [X, "another game's starter"]];

// The setting ----------------------------------------------------------------------------------------------------------
const turn = (on) => `update public.games set my_map = ${on} where id = '${gid}'`;
check(!(await flags()).includes('true'), 'it starts off in every game');
await stopped(P, save([]), 'saving a map while the setting is off', /isn't on/);
for (const [who, name] of people) await stopped(who, turn(true), `${name} turning it on by hand`);
const send = async (game, before) => (await as(P, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action)
  values ('${gid}', '@game', 'opinion', 'New setup', ${q({ name: 'New setup', sections: [], categories: {}, game, before })}, '${P}', 'game') returning id`)).rows[0].id;
const ship = (id) => `select public.ship_draft('${id}')`;
const late = await send({ myMap: true }, { myMap: false });
await stopped(S, ship(await send({ myMap: 'yes' }, { myMap: false })), 'a suggested setting that is not on or off', /on or off/);
await stopped(P, ship(late), 'its author publishing it', /moderators/);
await works(S, ship(await send({ myMap: true, genre: 'Cozy' }, { myMap: false, genre: 'Puzzle' })), 'the moderator publishes a suggested one, with another setting');
check(JSON.parse(await flags()).every((g) => g.my_map === (g.id === gid)), 'it is on, in that game only');
await stopped(S, ship(late), 'one sent before that went in', /changed since/);
await works(S, ship(await send({ genre: 'Racing' }, { genre: 'Cozy' })), 'a Draft about something else');
check((await flags()).includes('true'), 'leaves it on');
await stopped(S, ship(await send({ nonsense: true }, {})), 'a setting that does not exist', /can't be changed here/);
await works(S, turn(false), "the game's moderator turns it off by hand"); await works(S, turn(true), 'and on again');

// Saving -----------------------------------------------------------------------------------------------------------------
await stopped(null, save([]), 'a visitor saving a map', /permission denied/);
await works(P, save([{ x: 10.04, y: 100, card: C1.toUpperCase(), label: '  My\n farm ', extra: '<script>' }, { x: 0, y: 55.55, card: C1 }, { x: 5, y: 5, block: 'homes', label: '' }]), 'a player saves pins on an entry (twice) and a Block');
const own = async (uid) => (await as(uid, 'select id, layout, shared from public.player_maps')).rows;
const [first] = await own(P);
check(JSON.stringify(first.layout) === JSON.stringify({ pins: [{ x: 10, y: 100, card: C1, label: 'My farm' }, { x: 0, y: 55.6, card: C1 }, { x: 5, y: 5, block: 'homes' }] }) && !first.shared,
  'kept in order, tidied, with nothing extra, and private', JSON.stringify(first));
await works(P, save([{ x: 1, y: 2, card: C2 }]), 'saving again');
check((await own(P)).length === 1 && (await own(P))[0].id === first.id && (await own(P))[0].layout.pins.length === 1, 'replaces the same map');

for (const [pins, label, word] of [
  [[{ x: 1, y: 1, card: FAR }], "another game's entry", /isn't in this game/], [[{ x: 1, y: 1, block: 'far-homes' }], "another game's Block", /isn't in this game/],
  [[{ x: 1, y: 1, card: `${C1}'; drop` }], 'an id that is not one', /isn't in this game/], [[{ x: 1, y: 1, card: null }], 'an empty id', /isn't in this game/],
  [[{ x: 1, y: 1 }], 'a pin on nothing', /one entry, one Block or one note/], [[{ x: 1, y: 1, card: C1, block: 'homes' }], 'a pin on two things', /one entry, one Block or one note/],
  [[{ x: 101, y: 1, card: C1 }], 'a pin off the map', /off the map/], [[{ x: -1, y: 1, card: C1 }], 'a pin off the other side', /off the map/],
  [[{ x: '5', y: 1, card: C1 }], 'a spot in words', /no spot/], [['pin'], 'a pin that is not one', /no spot/],
  [[{ x: 1, y: 1, card: C1, label: 'x'.repeat(41) }], 'a label over 40 characters', /40 characters/], [[{ x: 1, y: 1, card: C1, label: { a: 1 } }], 'a label that is not words', /few words/],
  [Array.from({ length: 201 }, () => ({ x: 1, y: 1, card: C1 })), '201 pins', /200 pins/],
  [Array.from({ length: 200 }, () => ({ x: 1, y: 1, card: C1, label: 'x'.repeat(600) })), 'a map far too big', /isn't a map/],
]) await stopped(P, save(pins), label, word);
await stopped(P, `select public.save_my_map('${gid}', '[]'::jsonb)`, 'a list instead of a map', /isn't a map/);
await stopped(P, `select public.save_my_map('${gid}', null)`, 'nothing at all', /isn't a map/);
await stopped(P, save([], {}, other), 'a game with the setting off', /isn't on/);
await stopped(P, `select public.save_my_map('${gid}', '{"pins":[{"x":1e400,"y":1,"card":"${C1}"}]}'::jsonb)`, 'an enormous number', /off the map/);
await works(P, save(Array.from({ length: 200 }, (_, i) => ({ x: i / 2, y: 1, card: C1, label: 'x'.repeat(40) }))), '200 pins, each with the longest label');

// The picture under the grid
await works(P, save([], { base: 'spots' }), 'a map Block without a picture as the base');
check(!('base' in (await own(P))[0].layout), 'is the plain grid');
await db.exec(`update public.game_blocks set map = '{"picture":"a","w":10,"h":10}' where block_key = 'spots' and game_id = '${gid}'`);
await works(P, save([{ x: 3, y: 4, card: C1, label: 'Secret den' }], { base: 'spots' }), 'one with a picture');
check((await own(P))[0].layout.base === 'spots', 'is kept');

// Private ----------------------------------------------------------------------------------------------------------------
const id = first.id;
const seen = async (uid, map = id) => (await as(uid, open(map))).rows[0].m;
for (const [who, name] of [[S, "the game's moderator"], [X, 'another player']]) {
  check((await own(who)).length === 0 && (await seen(who)) === null, `${name} sees nothing of a private map, by table or by link`);
}
await stopped(null, 'select * from public.player_maps', 'a visitor reading the table', /permission denied/);
check((await seen(null)) === null && (await seen(P)) === null, 'nor does a visitor by link, and the link is off for its maker too');
const direct = [
  [`insert into public.player_maps (game_id, profile_id, shared) values ('${other}', '${X}', true)`, 'adding a map row'],
  [`update public.player_maps set shared = true where id = '${id}'`, 'sharing it'], [`update public.player_maps set layout = '{"pins":[]}' where id = '${id}'`, 'emptying it'],
  [`delete from public.player_maps where id = '${id}'`, 'deleting it']];
for (const [who, name] of [...people, [S, "the game's moderator"]]) for (const [sql, what] of direct) await stopped(who, sql, `${name} ${what} by hand`, /permission denied/);
await stopped(X, share(true), 'sharing with no map of their own', /pin on your map/);
await stopped(null, share(true), 'a visitor sharing', /permission denied/);

// Shared -----------------------------------------------------------------------------------------------------------------
await db.exec(`update public.profiles set display_name = 'Juniper' where id = '${P}'`);
check((await works(P, share(true), 'its maker shares it')).rows[0].id === id, 'and gets its link');
for (const [who, name] of [[null, 'a visitor'], [X, 'another player']]) {
  const m = await seen(who);
  check(m?.maker === 'Juniper' && m.game === gid && m.base === 'spots' && m.pins.length === 1 && m.pins[0].card === C1 && m.pins[0].x === 3, `${name} opens the link`, JSON.stringify(m));
  check(!JSON.stringify(m).includes('Secret') && !JSON.stringify(m).includes(P), `${name} gets no label and no account id`, JSON.stringify(m));
}
check((await own(X)).length === 0, 'the table still shows it to nobody else');
for (const [who, name] of people.filter(([w]) => w !== P)) for (const [sql, what] of direct) await stopped(who, sql, `${name} ${what} while it is shared`, /permission denied/);
await works(X, save([{ x: 9, y: 9, block: 'homes' }]), 'another player saves their own');
check((await seen(X)).pins[0].card === C1 && (await own(X)).length === 1, 'and the shared one is untouched');
await works(P, save([{ x: 7, y: 7, card: C2 }]), 'its maker moves on');
check((await seen(null)).pins[0].card === C2, 'and the link shows the newest');
const picture = (on) => db.exec(`update public.game_blocks set map = ${on ? `'{"picture":"a","w":10,"h":10}'` : 'null'} where block_key = 'spots' and game_id = '${gid}'`);
await works(S, turn(false), 'the setting goes off');
check((await seen(null))?.pins.length === 1, 'the link stays while the game has a map picture');
await picture(false);
check((await seen(null)) === null && (await own(P)).length === 1, 'the link closes, and the map is kept for its maker');
await works(P, share(false), 'its maker can still make it private'); await works(S, turn(true), 'the setting comes back'); await picture(true);
check((await seen(null)) === null, 'and the link stays closed');

// Over the community's map (20270108000000_map_overlay.sql) --------------------------------------------------------------
await works(S, turn(false), 'My map is off in this game');
const note = (words, more = {}) => ({ x: 20, y: 30, note: words, on: 'spots', ...more });
await works(P, save([note('  Locked door,\n come back '), { x: 40.04, y: 50, card: C1, on: 'spots', label: 'Farm here' }, { x: 7, y: 7, card: C2 }]), 'its map has a picture: a note, an entry over the map, and one from My map');
check(JSON.stringify((await own(P))[0].layout.pins) === JSON.stringify([{ x: 20, y: 30, on: 'spots', note: 'Locked door, come back' }, { x: 40, y: 50, on: 'spots', card: C1, label: 'Farm here' }, { x: 7, y: 7, card: C2 }]),
  'are kept, tidied, each on its map', JSON.stringify((await own(P))[0].layout.pins));
for (const [pins, label, word] of [
  [[note('')], 'a note with no words', /needs a few words/], [[note(' \n\t ')], 'a note of spaces', /needs a few words/], [[note(null)], 'an empty note', /few words/], [[note({ a: 1 })], 'a note that is not words', /few words/],
  [[note('x'.repeat(81))], 'a note over 80 characters', /80 characters/], [[note('Hi', { card: C1 })], 'a note on an entry', /one entry, one Block or one note/],
  [[note('Hi', { on: 'homes' })], 'a pin over a Block that is not a map', /map of this game/], [[note('Hi', { on: 'nowhere' })], 'a pin over no Block', /map of this game/],
  [[note('Hi', { on: null })], 'a pin over nothing', /map of this game/], [[note('Hi', { on: "a'; drop" })], 'a map that is not a name', /map of this game/],
]) await stopped(P, save(pins), label, word);
await works(P, save([note('Hi', { label: 'x'.repeat(400), extra: 1 })]), 'a note sent with a label and more');
check(JSON.stringify((await own(P))[0].layout.pins) === JSON.stringify([{ x: 20, y: 30, on: 'spots', note: 'Hi' }]), 'keeps only the note');
await works(P, save(Array.from({ length: 200 }, () => note('\u{1F5DD}'.repeat(80)))), '200 of the longest notes there can be');
await stopped(X, save([note('Hi')], {}, other), 'a game with neither the setting nor a picture', /isn't on/);
await db.exec(`update public.game_blocks set map = '{"zones":[]}' where game_id = '${other}' and block_key = 'spots'`);
await stopped(X, save([note('Hi')], {}, other), 'nor does a map with no picture count', /isn't on/);
for (const [who, name] of [[null, 'a visitor'], [P, 'a player']]) await stopped(who, `select public.my_map_on('${gid}')`, `${name} calling the inside function`, /permission denied/);
await works(P, save([note('Secret stash'), { x: 40, y: 50, card: C1, on: 'spots', label: 'Farm here' }]), 'a note and an entry');
check((await seen(null)) === null && (await seen(S)) === null, 'private, nobody else sees either');
await works(P, share(true), 'shared');
for (const [who, name] of [[null, 'a visitor'], [X, 'another player'], [S, "the game's moderator"]]) {
  const m = await seen(who);
  check(JSON.stringify(m.pins) === JSON.stringify([{ x: 40, y: 50, on: 'spots', card: C1 }]) && !/stash|Farm/.test(JSON.stringify(m)), `${name} sees the entry and its map, no note and no label`, JSON.stringify(m));
}
await db.exec(`update public.games set status = 'archived' where id = '${gid}'`);
check((await seen(null)) === null, 'an archived game closes its links'); await stopped(P, save([note('Hi')]), 'and saves nothing', /isn't on/);
await db.exec(`update public.games set status = 'draft' where id = '${gid}'`);
await picture(false); await works(S, turn(true), 'My map on again');
await works(P, save([note('Still here')]), 'a picture taken away never stops a save');
await works(P, share(false), 'private again'); await picture(true);

// Muted, and limits ------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.mutes (profile_id, game_id, reason, muted_by, by_village) values ('${P}', '${gid}', 'Rude', '${S}', false)`);
await stopped(P, share(true), 'sharing while muted in this game', /muted/);
await works(P, save([{ x: 7, y: 8, card: C2 }]), 'saving while muted'); await works(P, share(false), 'and making it private');
await db.exec(`update public.mutes set lifted_at = now()`);
await db.exec(`delete from public.write_log; insert into public.write_log (who, kind) select '${P}', 'my_map_share' from generate_series(1, 60)`);
await stopped(P, share(true), 'the 61st time sharing in an hour', /Slow down/); await works(P, share(false), 'going private is never held back');
await db.exec(`insert into public.write_log (who, kind) select '${P}', 'my_map' from generate_series(1, 600)`);
await stopped(P, save([]), 'the 601st save in an hour', /Slow down/); await works(X, save([]), "someone else's save");
await db.exec(`delete from auth.users where id = '${X}'`);
check((await db.query(`select count(*)::int as n from public.player_maps where profile_id = '${X}'`)).rows[0].n === 0, 'an account that goes takes its map with it');

// Pokopia ----------------------------------------------------------------------------------------------------------------
const before = await rows();
readout = (await db.exec(world)).at(-1).rows[0];
check(readout.world_page === false && (await rows()) === before, 'with no Pokopia here, its file does nothing');
await db.exec(`update public.games set my_map = false;
  insert into public.games (id, title, status, preset) values ('pokopia', 'Pokopia', 'live', (select preset from public.games limit 1));
  insert into public.app_pages (game_id, page_key, title, short, tint, position) values ('pokopia', 'buildings', 'Buildings', 'Buildings', 'teal', 6);`);
readout = (await db.exec(world)).at(-1).rows[0];
check(truths(readout, 4), 'with Pokopia, its readout is all true', JSON.stringify(readout));
const page = (await db.query(`select tint, position from public.app_pages where game_id = 'pokopia' and page_key = 'world'`)).rows[0];
check(page.tint === 'slate' && page.position === 7, 'its World Page comes last, in slate', JSON.stringify(page));
await db.exec(`update public.games set my_map = false where id = 'pokopia'`);
readout = (await db.exec(world)).at(-1).rows[0];
check(readout.my_map_on === false && readout.world_page, 'a second run never switches it back on');
