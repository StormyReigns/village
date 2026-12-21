// Checks 20261221000000_game_asks.sql (Build 20): asking for a game with no app yet. One ask per player per game name,
// names that differ only in case, spacing or punctuation count together, a player adds and takes away only their own,
// 30 asks an hour, nobody reads who asked, and a started game takes its asks with it. Same in-memory Postgres and
// Supabase-like stubs as own-drafts-check.mjs; every check goes in the way the browser does, as anon or a signed-in
// villager, straight at the table and functions.
// Usage: node supabase/tests/asks-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };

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
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text,
    owner_id text default nullif(current_setting('request.jwt.claim.sub', true), ''), created_at timestamptz default now());
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, delete on storage.objects to authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;
`);
for (const f of files) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const mine = files.find((f) => f.includes('_game_asks'));
const sql = readFileSync(join(process.argv[2], mine), 'utf8');
await db.exec(sql);
// Two asks before a game is listed (20261221100000): run again after the first, as it comes after it.
const two = files.find((f) => f.includes('_wanted_two_asks'));
const twoSql = two ? readFileSync(join(process.argv[2], two), 'utf8') : '';
if (two) await db.exec(twoSql);
ok('migrations applied, and the asks SQL runs twice');
if (two) {
  const r = (await db.query(twoSql.split('-- 2. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
  const no = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
  no.length ? bad('two-asks readout not all true: ' + no.join(', ')) : ok(`the two-asks readout says true on all ${Object.keys(r).length} lines`);
}
const readout = (await db.query(sql.split('-- 4. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
const off = Object.entries(readout).filter(([, v]) => v !== true).map(([k]) => k);
off.length ? bad('readout not all true: ' + off.join(', ')) : ok(`its readout says true on all ${Object.keys(readout).length} lines`);

// A, B and C play; S starts a game.
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222',
  C = '33333333-3333-3333-3333-333333333333', S = '44444444-4444-4444-4444-444444444444';
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}'), ('${S}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  update public.games set short_title = 'Fortune''s Weave' where id = 'fw';
`);

const as = async (uid, q) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(q); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, q, label) => { try { await as(uid, q); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const refused = async (uid, q, label, words) => {
  try { await as(uid, q); bad(label + ' (it went through)'); }
  catch (e) { !words || e.message.includes(words) ? ok(label + ' (refused)') : bad(`${label}: refused, but with "${e.message}"`); }
};
const count = async (q) => Number((await db.query(q)).rows[0].n);
const ask = (name) => `insert into public.game_asks (name) values ('${name.replace(/'/g, "''")}')`;
const wanted = async (name) => Number((await as(null, `select public.wanted_count('${name.replace(/'/g, "''")}') as n`)).rows[0].n);

// 1. One ask per player per name, names normalized together -----------------------------------------------------------
await works(A, ask('Elden Ring'), 'a player asks for Elden Ring');
await refused(A, ask('elden ring'), 'the same player asks again in other letters', 'duplicate key');
await refused(A, ask('  ELDEN-RING!  '), '...or with spaces and punctuation', 'duplicate key');
await works(B, ask('elden   ring'), 'another player asks for "elden   ring"');
await works(C, ask('Elden-Ring!'), 'a third asks for "Elden-Ring!"');
(await wanted('ELDEN RING')) === 3 ? ok('all three count as one game: 3 want it') : bad('wanted_count: ' + await wanted('ELDEN RING'));
const tidy = (await db.query(`select name, name_key from public.game_asks where asker_id = '${B}'`)).rows[0];
tidy.name === 'elden ring' && tidy.name_key === 'eldenring' ? ok('the database tidies the spacing and makes the key') : bad('stored as ' + JSON.stringify(tidy));
await refused(A, `insert into public.game_asks (name, name_key) values ('Hades', 'eldenring')`, 'a player cannot choose the key', 'permission denied');
await refused(A, `insert into public.game_asks (name, game_id) values ('Hades', 'fw')`, 'a player cannot link an ask to a game', 'permission denied');
await refused(A, ask("Fortune's Weave"), 'asking for a game already in Village', 'That game is already in Village.');
await refused(A, ask('x'), 'a name too short', '2 to 80 characters');
await refused(A, ask('y'.repeat(81)), 'a name too long', '2 to 80 characters');
await refused(A, ask('!!!'), 'a name with no letters or digits', '2 to 80 characters');

// 2. Only your own ------------------------------------------------------------------------------------------------------
const seen = (await as(C, `select asker_id from public.game_asks`)).rows;
seen.length === 1 && seen[0].asker_id === C ? ok('a player reads only their own asks') : bad('C read ' + JSON.stringify(seen));
await refused(null, `select * from public.game_asks`, 'signed out, the table is closed', 'permission denied');
await refused(null, ask('Hades'), 'signed out, nobody asks', 'permission denied');
await refused(C, `insert into public.game_asks (name, asker_id) values ('Hades', '${A}')`, 'a stranger asks in someone else\'s name', 'permission denied');
await as(C, `delete from public.game_asks where asker_id = '${A}'`);
(await count(`select count(*) as n from public.game_asks where asker_id = '${A}'`)) === 1 ? ok("a stranger can't take someone else's ask away") : bad("C deleted A's ask");
await refused(A, `update public.game_asks set name = 'Hades'`, 'nobody changes an ask (no update)', 'permission denied');
await works(B, `delete from public.game_asks where asker_id = '${B}' and name_key = 'eldenring'`, 'a player takes back their own ask');
(await wanted('Elden Ring')) === 2 ? ok('...and the count drops to 2') : bad('after taking back: ' + await wanted('Elden Ring'));
await works(B, ask('Elden Ring'), '...and can ask again');

// 3. Most wanted: counts, not who -----------------------------------------------------------------------------------
await works(A, ask('Hades II'), 'A asks for Hades II');
await works(B, ask('Hollow Knight: Silksong'), 'B asks for Silksong');
await works(C, ask('hollow knight silksong'), 'C asks for Silksong too');
const top = (await as(null, `select * from public.wanted_games(5)`)).rows;
const order = top.map((r) => `${r.name_key}:${r.asks}`).join(', ');
order === 'eldenring:3, hollowknightsilksong:2' ? ok('most wanted, signed out, by count: ' + order) : bad('most wanted: ' + order);
!top.some((r) => r.name_key === 'hadesii') ? ok('a game only one player asked for is not listed (its name stays private)') : bad('Hades II listed with one ask');
(await wanted('Hades II')) === 1 ? ok('...though its own count still answers "1 player wants Hades II"') : bad('wanted_count for Hades II: ' + await wanted('Hades II'));
top.every((r) => !('asker_id' in r)) ? ok('it never says who asked') : bad('who asked leaks');
(await as(null, `select * from public.wanted_games(1)`)).rows.length === 1 ? ok('it keeps to the number asked for') : bad('limit ignored');

// 4. Limits: 30 asks an hour, taking back and asking again counting each time ------------------------------------------
await db.exec(`delete from public.write_log`);
await works(C, `insert into public.game_asks (name) select 'Game number ' || i from generate_series(1, 30) i`, '30 asks in an hour');
await works(C, `delete from public.game_asks where asker_id = '${C}' and name like 'Game number%'`, 'C takes them all back');
await refused(C, ask('One too many'), 'the 31st ask in the hour is refused, even after taking back', 'Slow down a little: 30 asks an hour at most.');
await db.exec(`update public.write_log set at = now() - interval '61 minutes' where who = '${C}'`);
await works(C, ask('One more'), 'an hour later they ask again');
const fresh = (await db.query(`select created_at > now() - interval '1 minute' as f from public.game_asks where name = 'One more'`)).rows[0];
fresh?.f ? ok('an ask is dated when it arrives') : bad('created_at was not stamped');

// 5. A started game takes its asks with it ----------------------------------------------------------------------------
await db.exec(`insert into public.profiles (id, username, display_name) values ('${S}', 'starter', 'Starter') on conflict (id) do nothing`);
await as(S, `select public.start_game('Elden Ring', 'Elden Ring', 'PlayStation 5', '2022-02-25', 'Action RPG', 'fantasy')`).catch((e) => bad('start_game: ' + e.message));
const linked = await count(`select count(*) as n from public.game_asks where name_key = 'eldenring' and game_id is not null`);
linked === 3 ? ok("starting Elden Ring links its 3 asks to the new game") : bad(`linked ${linked} of 3`);
(await wanted('Elden Ring')) === 0 ? ok('...and it leaves Most wanted') : bad('still wanted: ' + await wanted('Elden Ring'));
const left = (await as(null, `select name_key from public.wanted_games(5)`)).rows.map((r) => r.name_key);
!left.includes('eldenring') ? ok('most wanted no longer lists it') : bad('still listed: ' + left);
await refused(B, ask('Elden Ring'), 'nobody asks for it again now it has an app', 'That game is already in Village.');
const mineLinked = (await as(A, `select game_id from public.game_asks where name_key = 'eldenring'`)).rows[0];
mineLinked?.game_id ? ok('a player who asked can see their ask now points at the game') : bad('A cannot see the link');
// The starter of the new game is just another player to the asks.
await refused(S, `update public.game_asks set game_id = null where name_key = 'eldenring'`, "the new game's starter cannot unlink the asks", 'permission denied');
await as(S, `delete from public.game_asks where name_key = 'eldenring'`);
(await count(`select count(*) as n from public.game_asks where name_key = 'eldenring'`)) === 3 ? ok("the new game's starter cannot delete the asks") : bad('starter deleted asks');

// 6. Everything internal stays internal --------------------------------------------------------------------------------
await refused(A, `select public.game_asks_check()`, 'nobody calls the check straight', 'permission denied');
await refused(null, `select public.game_asks_link()`, 'nobody calls the link straight', 'permission denied');

if (process.exitCode) console.log('\nSome asks checks FAILED.'); else console.log('\nAll asks checks passed.');
