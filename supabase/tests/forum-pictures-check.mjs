// Checks 20261223000000_forum_pictures.sql: pictures in the site forum and Village talk, poll choices' pictures there,
// and deleting chat pictures. Storage has only the rules our migrations make (as live), so a delete that would quietly
// do nothing there does nothing here. Every check goes straight at the tables, as anon or a signed-in villager.
// Usage: node supabase/tests/forum-pictures-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_forum_pictures'));
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const run = async (f) => { try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };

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
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, delete on storage.objects to anon, authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;
`);
for (const f of files.filter((f) => f < mine)) await run(f);

// A and B play; S started the game "talk"; M moderates Fortune's Weave; V is a Village moderator.
const id = (n) => `${String(n).repeat(8)}-1111-1111-1111-111111111111`;
const [A, B, S, M, V] = [1, 2, 3, 4, 5].map(id);
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${S}'), ('${M}'), ('${V}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('talk', 'Talk', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${S}', 'talk'), ('${V}', null);
`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const refused = async (uid, sql, why, label) => {
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { why.test(e.message) ? ok(label + ' (refused)') : bad(`${label}: refused for another reason: ${e.message}`); }
};
const up = (path, bucket = 'chat-images') => `insert into storage.objects (bucket_id, name) values ('${bucket}', '${path}')`;
const del = async (uid, path) => { await as(uid, `delete from storage.objects where name = '${path}'`); };
const there = async (path) => (await db.query(`select 1 from storage.objects where name = '${path}'`)).rows.length > 0;
const POLICY = /row-level security/, FOLDER = /game's folder/, HERE = /uploaded here/;

// Before: what's wrong today.
await refused(A, up(`_site/${A}/0.webp`), FOLDER, 'before: no pictures outside a game');
await works(A, up(`fw/${A}/old.webp`), 'before: a picture in a game chat');
await del(M, `fw/${A}/old.webp`);
(await there(`fw/${A}/old.webp`)) ? ok('before: a moderator deleting it does nothing (the bug)') : bad('the bug isn’t reproduced');

await run(mine); await run(mine);
ok('the migration runs twice');
const readout = (await db.query(readFileSync(join(dir, mine), 'utf8').split('-- Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
const off = Object.entries(readout).filter(([, v]) => v !== true).map(([k]) => k);
off.length ? bad('readout not all true: ' + off.join(', ')) : ok(`its readout says true on all ${Object.keys(readout).length} lines`);

// Uploading
await works(A, up(`_site/${A}/1.webp`), 'a picture for the site forum');
await works(A, up(`_talk/${A}/1.webp`), 'a picture for Village talk');
await works(A, up(`fw/${A}/1.webp`), 'a picture for a game chat, as before');
await refused(null, up(`_site/${A}/2.webp`), POLICY, 'signed out');
await refused(B, up(`_site/${A}/2.webp`), POLICY, 'into someone else’s folder');
await refused(A, up('_site/2.webp'), POLICY, 'with no folder of your own');
await refused(A, up(`_staff/${A}/2.webp`), FOLDER, 'a folder that is no place');
await refused(A, up(`site/${A}/2.webp`), FOLDER, 'a place without its underscore');
await refused(A, up(`_site/${A}/2.webp`, 'guide-pictures'), FOLDER, 'a guide picture outside a game');
await refused(A, up(`_talk/${A}/2.webp`, 'map-pictures'), FOLDER, 'a map picture outside a game');
try { await db.exec(`insert into public.games (id, title, status, preset) values ('_site', 'Mine', 'live', 'tactics-rpg')`); bad('a game took the _site folder'); }
catch { ok('no game can be called _site (refused)'); }

// Seeing and deleting
const sees = async (uid) => (await as(uid, `select name from storage.objects`)).rows.map((r) => r.name).sort();
(await sees(null)).length === 0 ? ok('signed out, nobody lists files') : bad('anon lists files');
(await sees(B)).length === 0 ? ok('a villager can’t list other people’s files') : bad('B lists files');
(await sees(A)).length === 4 ? ok('you see your own') : bad('A sees ' + (await sees(A)));
(await sees(M)).every((n) => n.startsWith('fw/')) ? ok('a game’s moderator sees only that game’s') : bad('M sees ' + (await sees(M)));
for (const [who, name] of [[B, 'a stranger'], [M, 'another game’s moderator'], [S, 'the starter of a game called talk'], [null, 'someone signed out']]) {
  await del(who, `_talk/${A}/1.webp`);
  (await there(`_talk/${A}/1.webp`)) ? ok(`${name} can’t delete a Village talk picture`) : bad(`${name} deleted a Village talk picture`);
}
await del(V, `_talk/${A}/1.webp`);
(await there(`_talk/${A}/1.webp`)) ? bad('a Village moderator’s delete did nothing') : ok('a Village moderator deletes it');
await del(A, `_site/${A}/1.webp`);
(await there(`_site/${A}/1.webp`)) ? bad('your own delete did nothing') : ok('you delete your own');
await del(M, `fw/${A}/old.webp`);
(await there(`fw/${A}/old.webp`)) ? bad('the game moderator’s delete still does nothing') : ok('a game’s moderator’s delete works now (the fix)');

// Posts and polls
const pic = (path) => JSON.stringify([{ path, w: 8, h: 8 }]);
const poll = (path) => JSON.stringify({ options: [{ label: 'One', image: { path, w: 8, h: 8 } }, { label: 'Two' }], ends_at: null });
const topic = (s) => `(select id from public.chat_topics where scope = '${s}' and key = 'ideas')`;
const post = (s, col, val, who = A) => `insert into public.chat_messages (scope, topic_id, author_id, body, ${col}) values ('${s}', ${topic(s)}, '${who}', 'Look', '${val}')`;
await works(A, post('site', 'attachments', pic(`_site/${A}/1.webp`)), 'a site post with a picture');
await works(A, post('site', 'poll', poll(`_site/${A}/1.webp`)), 'a site poll with a picture on a choice');
await works(A, post('talk', 'poll', poll(`_talk/${A}/1.webp`)), 'a Village talk poll with one');
await refused(A, post('site', 'poll', poll(`_talk/${A}/1.webp`)), HERE, 'a site poll with Village talk’s picture');
await refused(A, post('site', 'poll', poll(`fw/${A}/1.webp`)), HERE, 'a site poll with a game’s picture');
await refused(A, post('site', 'poll', poll(`_site/${B}/1.webp`)), HERE, 'a poll with someone else’s picture');
await refused(A, post('site', 'poll', poll(`_site/${A}/../x`)), HERE, 'a poll path that climbs out');
const gamePoll = (path) => `insert into public.chat_messages (game_id, author_id, body, poll) values ('fw', '${A}', 'Look', '${poll(path)}')`;
await works(A, gamePoll(`fw/${A}/1.webp`), 'a game poll, as before');
await refused(A, gamePoll(`_site/${A}/1.webp`), HERE, 'a game poll with the site’s picture');

// The daily 50 is shared by every place, and deleting doesn't hand any back.
for (let i = 0; i < 50; i++) await as(B, up(`${['_site', '_talk', 'fw'][i % 3]}/${B}/${i}.webp`));
await del(B, `_site/${B}/0.webp`);
for (const f of ['_site', '_talk', 'fw']) await refused(B, up(`${f}/${B}/51.webp`), /50 pictures a day/, `the 51st picture of the day, in ${f}`);
