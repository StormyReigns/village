// Checks the tidy-videos SQL (20261219200000_video_tidy.sql) on an in-memory Postgres with the same Supabase-like
// stubs as schema-check.mjs: plays counted once per viewer per day, plays in the totals, "Yes, mine's better" only
// at 3+ videos, and the daily cap for new accounts (with when they can add again).
// Usage: node supabase/tests/videos-check.mjs supabase/migrations
/* eslint-disable @typescript-eslint/no-unused-expressions */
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
`);
for (const f of files) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('video_tidy'))), 'utf8'));
// The amounts are settings since then, so that file runs again after an older one, as its header says.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_limit_settings'))), 'utf8'));
ok('migrations applied, and the tidy-videos SQL runs twice');

// MOD moderates every game; OLD joined a month ago; NEW joined today; NEW2 joined 6 days and 23 hours ago.
const MOD = '11111111-1111-1111-1111-111111111111', OLD = '22222222-2222-2222-2222-222222222222';
const NEW = '33333333-3333-3333-3333-333333333333', NEW2 = '44444444-4444-4444-4444-444444444444';
const CARD = '55555555-5555-5555-5555-555555555555', CARD2 = '66666666-6666-6666-6666-666666666666';
await db.exec(`
  insert into auth.users (id) values ('${MOD}'), ('${OLD}'), ('${NEW}'), ('${NEW2}');
  update public.profiles set created_at = now() - interval '30 days' where id in ('${MOD}', '${OLD}');
  update public.profiles set created_at = now() - interval '6 days 23 hours' where id = '${NEW2}';
  insert into public.moderators (profile_id, game_id) values ('${MOD}', null);
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.game_blocks (game_id, block_key, title) values ('fw', 'people', 'Units');
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'people', 'cai'), ('${CARD2}', 'fw', 'people', 'mira');
`);

const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const fails = async (uid, sql) => { try { await as(uid, sql); return null; } catch (e) { return e; } };
const id = (n) => `aaaaaaaa-0000-0000-0000-00000000000${n}`;
const yt = (n) => `video000000${n}`.slice(-11);
const add = (uid, n, card = CARD) => `insert into public.videos (id, card_id, youtube_id, added_by) values ('${id(n)}', '${card}', '${yt(n)}', '${uid}')`;

// Plays ---------------------------------------------------------------------------------------------
await as(MOD, add(MOD, 1));
await as(OLD, `select public.count_video_play('${id(1)}')`);
await as(OLD, `select public.count_video_play('${id(1)}')`);
await as(null, `select public.count_video_play('${id(1)}', 'browser-one')`);
await as(null, `select public.count_video_play('${id(1)}', 'browser-one')`);
await as(null, `select public.count_video_play('${id(1)}', 'browser-two')`);
await as(null, `select public.count_video_play('${id(1)}')`);
await as(null, `select public.count_video_play('${id(1)}', 'bad key; drop')`);
const t1 = (await as(null, `select helped, not_helped, plays from public.video_tallies(array['${id(1)}']::uuid[])`)).rows[0];
t1?.plays === 3 ? ok('a play counts once per viewer per day (1 signed in, 2 browsers; none without a key)') : bad('plays ' + JSON.stringify(t1));
await db.exec(`update public.video_plays set day = day - 1 where viewer = '${OLD}'`);
await as(OLD, `select public.count_video_play('${id(1)}')`);
const t2 = (await as(null, `select plays from public.video_tallies(array['${id(1)}']::uuid[])`)).rows[0];
t2?.plays === 4 ? ok('the same viewer counts again the next day') : bad('next day ' + JSON.stringify(t2));
(await fails(OLD, `select * from public.video_plays`)) ? ok('nobody reads plays directly') : bad('video_plays readable');
(await fails(OLD, `insert into public.video_plays (video_id, viewer) values ('${id(1)}', '${OLD}')`)) ? ok('nobody writes plays directly') : bad('video_plays writable');

// "Yes, mine's better" --------------------------------------------------------------------------------
await as(OLD, add(OLD, 2));
await as(OLD, add(OLD, 3));
// Two videos were there before video 3: too few.
(await fails(OLD, `select public.back_my_video('${id(3)}')`))?.message.includes('3 videos') ? ok('no self-upvote where there were under 3 videos') : bad('back_my_video under 3');
await as(OLD, add(OLD, 4));
(await fails(MOD, `select public.back_my_video('${id(4)}')`)) ? ok('only whoever added it backs it') : bad('someone else backed it');
await as(OLD, `select public.back_my_video('${id(4)}')`);
await as(OLD, `select public.back_my_video('${id(4)}')`);
const t4 = (await as(null, `select helped from public.video_tallies(array['${id(4)}']::uuid[])`)).rows[0];
t4?.helped === 1 ? ok('"Yes, mine\'s better" is one upvote from whoever added it, once') : bad('backed ' + JSON.stringify(t4));
(await fails(OLD, `insert into public.video_votes (video_id, voter_id, value) values ('${id(3)}', '${OLD}', 1)`)) ? ok('still no voting on your own video otherwise') : bad('voted on own video');
await db.exec(`update public.videos set created_at = now() - interval '11 minutes' where id = '${id(4)}'; delete from public.video_votes where video_id = '${id(4)}'`);
(await fails(OLD, `select public.back_my_video('${id(4)}')`))?.message.includes('right after') ? ok('only right after adding it') : bad('backed late');

// The daily cap ---------------------------------------------------------------------------------------
for (const n of [5, 6, 7]) await as(NEW, add(NEW, n, CARD2));
const capped = await fails(NEW, add(NEW, 8, CARD2));
capped?.message === 'New accounts can add 3 videos a day.' ? ok('a new account\'s 4th video in a day is refused') : bad('cap ' + capped?.message);
const again = Date.parse((capped?.hint ?? '').replace(/^again:/, ''));
const first = Date.parse((await db.query(`select created_at from public.videos where id = '${id(5)}'`)).rows[0].created_at);
Math.abs(again - (first + 86400000)) < 2000 ? ok('it says when: a day after the first of the three') : bad('again ' + capped?.hint);
await db.exec(`update public.videos set created_at = created_at - interval '25 hours' where id = '${id(5)}'`);
(await fails(NEW, add(NEW, 8, CARD2))) ? bad('still capped after a day') : ok('a day later there\'s room again');
// Removing doesn't make room.
await as(NEW, `select public.remove_video('${id(8)}')`);
(await fails(NEW, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD2}', 'video00000x', '${NEW}')`))?.message.includes('3 videos a day')
  ? ok('deleting your own video doesn\'t make room') : bad('delete made room');
// Almost a week old: the cap ends with the week, not a day later.
for (const n of [1, 2, 3]) await as(NEW2, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD2}', 'videoNEW2-${n}', '${NEW2}')`);
const c2 = await fails(NEW2, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD2}', 'videoNEW2-4', '${NEW2}')`);
const joined2 = Date.parse((await db.query(`select created_at from public.profiles where id = '${NEW2}'`)).rows[0].created_at);
Math.abs(Date.parse((c2?.hint ?? '').replace(/^again:/, '')) - (joined2 + 7 * 86400000)) < 2000 ? ok('nearly a week old: it says the week\'s end') : bad('week end ' + c2?.hint);
// Older accounts and moderators: no cap (under the hourly limit).
for (const n of [1, 2, 3, 4]) await as(OLD, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD2}', 'videoOLD--${n}', '${OLD}')`);
ok('an older account adds a 4th video in a day');
await db.exec(`update public.profiles set created_at = now() where id = '${MOD}'`);
for (const n of [1, 2, 3, 4]) await as(MOD, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD2}', 'videoMOD--${n}', '${MOD}')`);
ok('a moderator has no cap, even with a new account');
