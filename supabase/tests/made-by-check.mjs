// Checks the line that says who made a game (20270117000000_made_by.sql) on an in-memory Postgres with the same Supabase-like
// stubs as setup-defaults-check.mjs: a game starts with it or without, its moderators save it, anyone else suggests it, a visitor,
// a stranger and another game's starter can't write it, and running the SQL again never brings a line back.
// Usage: node supabase/tests/made-by-check.mjs supabase/migrations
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
const def = async () => (await db.query(`select pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure) as d`)).rows[0].d;
let old;
for (const f of files) {
  if (f.includes('_made_by')) {
    old = await def();
    // Pokopia is on the live site but in no migration.
    await db.exec(`insert into public.games (id, title, platform, status, preset) values ('pokopia', 'Pokemon Pokopia', 'Switch 2', 'live', 'cozy') on conflict do nothing`);
  }
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const now = await def();
const have = new Set(now.split('\n')), gone = old.split('\n').filter((l) => !have.has(l));
check(gone.length === 1 && gone[0].includes("'releaseDate', 'genre', 'shade'"), 'one line of ship_game changed, the rest only added', JSON.stringify(gone));
const made = async (id) => (await db.query(`select made_by from public.games where id = '${id}'`)).rows[0].made_by;
check(await made('fortunes-weave') === 'Intelligent Systems, published by Nintendo' && await made('ocarina-of-time') === 'published by Nintendo'
  && await made('pokopia') === 'KOEI TECMO GAMES, published by Nintendo', 'the three games have theirs');

// Again, pasted with Windows line endings; a line taken away stays away ------------------------------------------------
const mine = read('_made_by'), win = (s) => s.replace(/\r?\n/g, '\r\n');
const truths = (r) => Object.values(r).length === 6 && Object.values(r).every((v) => v === true);
await db.exec(`update public.games set made_by = null where id = 'pokopia'`);
let readout = (await db.exec(win(mine))).at(-1).rows[0];
check(truths(readout) && await def() === now, 'it runs twice, changes nothing the second time, and its readout is all true', JSON.stringify(readout));
check(await made('pokopia') === null, 'a line a moderator took away stays away');
for (const f of ['page_names', 'setup_defaults', '_my_map', '_limit_settings']) await db.exec(read(f));
readout = (await db.exec(mine)).at(-1).rows[0];
check(truths(readout), 'after the older migrations run again, it puts its lines back', JSON.stringify(readout));
await db.exec(read('_my_map')); await db.exec(read('setup_defaults'));
check((await def()).split('made_by      = case').length === 2, 'and running those two after it loses nothing');

// People and games ----------------------------------------------------------------------------------------------------
const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555', E = '66666666-6666-6666-6666-666666666666';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}'), ('${E}');`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const fails = async (uid, sql, label, word) => {
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { check(e.message.includes(word), label + ' (refused)', `wrong reason "${e.message}"`); }
};
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const start = (title, short, by) => `select public.start_game(${q(title)}, ${q(short)}, 'PC', '2027-02-01'::date, 'Puzzle', 'cozy', ${by === null ? 'null' : q(by)}) as id`;

// Starting one --------------------------------------------------------------------------------------------------------
await fails(null, start('Hollow Spire', 'Spire', 'Tall Order'), 'signed out, nobody starts a game this way either', 'permission denied');
await fails(S, start('Hollow Spire', 'Spire', 'x'.repeat(121)), 'a line over 120', '2 to 120');
check((await db.query(`select count(*)::int as n from public.games where created_by = '${S}'`)).rows[0].n === 0, 'and no game was made');
const gid = (await as(S, start('Hollow Spire', 'Spire', '  Tall   Order,\n published by Big House '))).rows[0].id;
check(gid === 'spire' && await made(gid) === 'Tall Order, published by Big House', 'a game starts with its line, tidied', await made(gid));
check((await as(S, `select public.is_moderator('spire') as m`)).rows[0].m, 'its starter moderates it, as before');
await fails(S, start('Second Game', 'Second', 'Tall Order'), 'the one-a-day limit still counts', '1 game a day');
await fails(E, start('hollow spire', 'HS', 'Me'), 'a game already here is still refused', 'already in Village');
const tower = (await as(X, start('Other Tower', 'Tower', '  '))).rows[0].id;
check(await made(tower) === null, 'an empty box is no line');
const plain = (await as(E, `select public.start_game('Plain Game', 'Plain', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
check(await made(plain) === null, "today's way of starting one still works");

// Writing the table directly ------------------------------------------------------------------------------------------
await fails(null, `update public.games set made_by = 'Me' where id = '${gid}'`, 'a visitor writes it', 'permission denied');
for (const [who, name] of [[P, 'a stranger'], [X, "another new game's starter"]]) for (const id of [gid, 'fortunes-weave']) {
  await as(who, `update public.games set made_by = 'Me' where id = '${id}'`);
  check(await made(id) !== 'Me', `${name} changes nothing in ${id}`);
}
await fails(S, `insert into public.games (id, title, platform, status, preset, made_by) values ('mine', 'Mine', 'PC', 'live', 'custom', 'Me')`, 'a starter adds a game by hand', 'permission denied');
await fails(S, `update public.games set made_by = 'Me', status = 'live' where id = '${gid}'`, 'its starter launches it along with the line', 'permission denied');
for (const [v, what] of [["''", 'empty words'], ["' Me'", 'a space in front'], ["repeat('x', 121)", 'over 120'], ["E'Me\\nand you'", 'two lines']])
  await fails(S, `update public.games set made_by = ${v} where id = '${gid}'`, `its own starter saves ${what}`, 'games_made_by_ok');
await as(S, `update public.games set made_by = 'Tall Order' where id = '${gid}'`);
check(await made(gid) === 'Tall Order', 'its own starter saves a good one');
check((await as(null, `select made_by from public.games where id = '${gid}'`)).rows[0].made_by === 'Tall Order', 'everyone reads it');

// Suggesting it -------------------------------------------------------------------------------------------------------
const send = async (madeBy, was) => (await as(P, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action)
  values ('${gid}', '@game', 'opinion', 'New settings', ${q(JSON.stringify({ name: 'New settings', sections: [], categories: {}, game: { madeBy }, before: { madeBy: was } }))}::jsonb, '${P}', 'game') returning id`)).rows[0].id;
const good = await send(' Tall Order and Friends ', 'Tall Order'), late = await send('Someone', 'Tall Order');
await fails(P, `select public.ship_draft('${good}')`, 'a stranger publishes their own suggestion', 'moderators');
await fails(X, `select public.ship_draft('${good}')`, "another game's starter publishes it", 'moderators');
await as(S, `select public.ship_draft('${good}')`);
check(await made(gid) === 'Tall Order and Friends', 'its moderator publishes a suggested line');
await fails(S, `select public.ship_draft('${late}')`, 'a suggestion from before that', 'changed since');
for (const v of ['x'.repeat(121), 'x', 'Me\nand you', { a: 1 }]) {
  const id = await send(v, 'Tall Order and Friends');
  await fails(S, `select public.ship_draft('${id}')`, `a suggested ${JSON.stringify(v).slice(0, 14)}`, '2 to 120');
}
const clear = await send(null, 'Tall Order and Friends');
await as(S, `select public.ship_draft('${clear}')`);
check(await made(gid) === null, 'a suggestion can take it away');
