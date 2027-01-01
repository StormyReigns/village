// Checks a game's default skin, a Block's default view and Picture fields (20270106000000_setup_defaults.sql) on an
// in-memory Postgres with the same Supabase-like stubs as powers-check.mjs: moderators save them, anyone else suggests,
// nothing else in the two publishing functions changed, and a visitor, a player and another game's starter can't write.
// Usage: node supabase/tests/setup-defaults-check.mjs supabase/migrations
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
const defs = async () => (await db.query(`select pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure) as game, pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) as setup`)).rows[0];
const run = async (f) => { try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
// Up to its own first, as the database was when it ran: 20270129000000_more_maps.sql later moves the map checks out of ship_setup. Then the rest.
const own = files.find((f) => f.includes('setup_defaults'));
for (const f of files.filter((f) => f < own)) await run(f);
const old = await defs();
await run(own);

// Only the meant lines changed --------------------------------------------------------------------------------------
const now = await defs();
const gone = (a, b) => { const have = new Set(b.split('\n')); return a.split('\n').filter((l) => !have.has(l)); };
check(gone(old.game, now.game).length === 3 && gone(old.setup, now.setup).length === 3, 'only the lines it means to change changed in the two functions',
  JSON.stringify([gone(old.game, now.game), gone(old.setup, now.setup)]));

// Again, with Windows line endings, as it may be pasted; and over older functions, themselves pasted that way.
const mine = read('setup_defaults'), win = (s) => s.replace(/\r?\n/g, '\r\n');
const truths = (r) => Object.values(r).length === 9 && Object.values(r).every((v) => v === true);
let readout = (await db.exec(win(mine))).at(-1).rows[0];
check(truths(readout), 'it runs twice, and its readout is all true', JSON.stringify(readout));
check(JSON.stringify(await defs()) === JSON.stringify(now), 'the second run changes nothing');
await db.exec(win(read('zone_points'))); await db.exec(win(read('page_names')));
readout = (await db.exec(win(mine))).at(-1).rows[0];
check(truths(readout), 'after the older migrations run again, it puts its lines back', JSON.stringify(readout));
readout = (await db.exec(mine)).at(-1).rows[0];
check(truths(readout) && (await defs()).setup.split('default_view = nullif').length === 2, 'and never twice');

// A function that isn't as expected: it stops, and changes nothing at all.
await db.exec(read('page_names'));
await db.exec((await defs()).game.replace("'symbols', g.symbols);", "'symbols', g.symbols );"));
const odd = await defs();
let said = '';
try { await db.exec(mine); } catch (e) { said = e.message; await db.exec('rollback'); }
check(/Nothing was changed/.test(said) && JSON.stringify(await defs()) === JSON.stringify(odd), 'a function it does not recognize: it stops, and nothing changed', said);
await db.exec(read('page_names')); await db.exec(mine);
for (const f of files.filter((f) => f > own)) await run(f);

// People and games --------------------------------------------------------------------------------------------------
const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}');`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const start = async (who, title, short) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
const gid = await start(S, 'Hollow Spire', 'Spire');
await start(X, 'Other Tower', 'Tower');
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${gid}', 'people', 'People', 'People', 50);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'heroes', 'people', 'characters', 'Heroes', 0), ('${gid}', 'empty', 'people', 'characters', 'Empty', 1);`);
const skin = async () => (await db.query(`select default_skin from public.games where id = '${gid}'`)).rows[0].default_skin;
const block = async (key = 'heroes') => (await db.query(`select type, default_view, fields from public.game_blocks where game_id = '${gid}' and block_key = '${key}'`)).rows[0];
const state = async () => JSON.stringify([await skin(), await block(), await block('empty')]);
/** Refused, or no row reached; either way nothing changed. */
const stopped = async (uid, sql, label, word) => {
  const was = await state(); let why = 'no row was theirs';
  try { const r = await as(uid, sql); if (r.affectedRows) why = ''; } catch (e) { why = e.message; }
  check(why && (!word || word.test(why)) && (await state()) === was, `${label} (stopped)`, `"${why}"`);
};
check((await skin()) === null && (await block()).default_view === null, 'both start empty, so nothing looks different');

// By hand: the game's moderators only ---------------------------------------------------------------------------------
const setSkin = (v) => `update public.games set default_skin = ${v} where id = '${gid}'`;
const setView = (v) => `update public.game_blocks set default_view = ${v} where game_id = '${gid}' and block_key = 'heroes'`;
await works(S, setSkin(`'pixel'`), "the game's moderator sets a default skin");
await works(S, setView(`'list'`), 'and a default view');
check((await skin()) === 'pixel' && (await block()).default_view === 'list', 'both are saved');
const seen = (await as(null, `select g.default_skin, b.default_view from public.games g join public.game_blocks b on b.game_id = g.id and b.block_key = 'heroes' where g.id = '${gid}'`)).rows[0];
check(seen?.default_skin === 'pixel' && seen.default_view === 'list', 'a signed-out visitor can read both');
for (const [who, name] of [[null, 'a visitor'], [P, 'a player'], [X, "another game's starter"]]) {
  await stopped(who, setSkin(`'fantasy'`), `${name} setting the skin by hand`);
  await stopped(who, setView(`'profiles'`), `${name} setting the view by hand`);
}
await stopped(S, setSkin(`'"><script>'`), 'a skin that is not a plain word', /games_default_skin_ok/);
await stopped(S, setView(`'List view'`), 'a view that is not a plain word', /game_blocks_default_view_ok/);
await works(S, setSkin('null'), 'the skin can go back to none');

// Suggested as a Draft -------------------------------------------------------------------------------------------------
const send = async (action, key, content) => (await as(P, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action)
  values ('${gid}', '${key}', 'opinion', 'New setup', ${q({ name: 'New setup', sections: [], categories: {}, ...content })}, '${P}', '${action}') returning id`)).rows[0].id;
const ship = (id) => `select public.ship_draft('${id}')`;
const game = (g, before) => send('game', '@game', { game: g, before });
const setup = (s, before, key = 'heroes') => send('setup', key, { setup: s, before });

const a = await game({ defaultSkin: 'fantasy', genre: 'Action' }, { defaultSkin: null, genre: 'Puzzle' });
const late = await game({ defaultSkin: 'pixel' }, { defaultSkin: null });
check((await skin()) === null, 'a suggested skin changes nothing while it waits');
await stopped(P, ship(a), 'its author publishing it', /moderators/);
await works(S, ship(a), 'the moderator publishes it, with another setting in the same Draft');
check((await skin()) === 'fantasy', 'the skin is in');
await stopped(S, ship(late), 'one sent before that went in', /changed since/);
await stopped(S, ship(await game({ defaultSkin: 'No Such;' }, { defaultSkin: 'fantasy' })), 'a suggested skin that is not a plain word', /one of the skins/);
await works(S, ship(await game({ genre: 'Racing' }, { genre: 'Action' })), 'a Draft about something else');
check((await skin()) === 'fantasy', 'leaves the skin alone');
await works(S, ship(await game({ defaultSkin: null }, { defaultSkin: 'fantasy' })), 'a Draft taking the skin off');
check((await skin()) === null, 'puts it back to none');

const fields = [{ key: 'Map', label: 'Map', kind: 'picture', full: true }];
const v = await setup({ view: 'profiles' }, { view: 'list' });
const lateView = await setup({ view: 'profiles', fields }, { view: null, fields: null, stats: null });
await stopped(P, ship(v), 'a player publishing a view', /moderators/);
await works(S, ship(v), 'a suggested view on its own is published');
check((await block()).default_view === 'profiles' && (await block()).fields === null, 'the view is in, and the fields are as they were');
await stopped(S, ship(lateView), 'a view sent from an older setup, with fields beside it: neither goes in', /changed since/);
await works(S, ship(await setup({ fields, stats: null, view: null }, { fields: null, stats: null, view: 'profiles' })), 'a Picture field shown full width, and no default view, in one Draft');
check((await block()).default_view === null && (await block()).fields?.[0].full === true, 'both are in');
await works(S, ship(await setup({ fields: [...fields, { key: 'Age', label: 'Age', kind: 'text' }], stats: null }, { fields, stats: null })), 'a setup that says nothing about the view still works');
await stopped(S, ship(await setup({ view: 'Not a view' }, { view: null })), 'a suggested view that is not a plain word', /views/);
await stopped(S, ship(await setup({ fields: [{ key: 'X', label: 'X', kind: 'video' }], stats: null }, { fields: (await block()).fields, stats: null })), 'a kind of field that does not exist', /kind we don't know/);
await db.exec(`update public.game_blocks set default_view = 'list' where game_id = '${gid}' and block_key = 'empty'`);
await works(S, ship(await setup({ type: 'items' }, { type: 'characters' }, 'empty')), 'an empty Block gets a new type');
check((await block('empty')).type === 'items' && (await block('empty')).default_view === null, 'and its old default view goes');
for (const [who, name] of [[null, 'a visitor'], [P, 'a player'], [S, 'a moderator']]) {
  await stopped(who, `select public.ship_setup(d) from public.drafts d where d.id = '${lateView}'`, `${name} calling the inside function`, /permission denied/);
  await stopped(who, `select public.ship_game(d) from public.drafts d where d.id = '${late}'`, `${name} calling the other one`, /permission denied/);
}
