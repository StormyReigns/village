// Checks 20270109000000_youtube_details.sql on an in-memory Postgres: only the server writes what YouTube said, only rows
// that changed are written, gone videos lose their details, what's unused is deleted, and lookups are capped.
// Usage: node supabase/tests/youtube-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const check = (good, m, extra) => {
  console.log(good ? '  ok   ' + m : `  FAIL ${m} ${extra === undefined ? '' : JSON.stringify(extra)}`);
  if (!good) process.exitCode = 1;
};

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
for (const f of files) {
  try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const again = await db.exec(readFileSync(join(dir, files.find((f) => f.includes('_youtube_details'))), 'utf8'));
const { videos_to_fill, ...says } = again.at(-1).rows[0];
check(Object.values(says).every((v) => v === true) && videos_to_fill === 0, 'the SQL runs twice, and its readout is all true', says);

const OLD = '22222222-2222-2222-2222-222222222222', STARTER = '33333333-3333-3333-3333-333333333333';
const CARD = '55555555-5555-5555-5555-555555555555', CARD2 = '66666666-6666-6666-6666-666666666666';
await db.exec(`
  insert into auth.users (id) values ('${OLD}'), ('${STARTER}');
  update public.profiles set created_at = now() - interval '30 days';
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${STARTER}', 'fw');
  insert into public.game_blocks (game_id, block_key, title) values ('fw', 'people', 'Units');
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'people', 'cai'), ('${CARD2}', 'fw', 'people', 'mira');
`);

const as = async (who, sql, params) => {
  const role = who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon';
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false);`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const refused = async (who, sql) => { try { await as(who, sql); return null; } catch (e) { return e.message; } };

const A = 'videoaaaaaa', B = 'videobbbbbb', C = 'videocccccc';
const CH = 'UC' + 'a'.repeat(22), CH2 = 'UC' + 'b'.repeat(22);
const channel = (id, more = {}) => ({ id, name: 'Some Creator', handle: '@some', avatar_url: 'https://yt3.ggpht.com/a', subscribers: 1200, ...more });
const video = (youtube_id, more = {}) => ({
  youtube_id, state: 'ok', channel_id: CH, title: 'Chapter 9', thumb_url: 'https://i.ytimg.com/vi/x/hq.jpg', seconds: 272,
  published_at: '2026-11-01T10:00:00Z', views: 5000, likes: 40, ...more,
});
const save = async (channels, videos, tidy = false) =>
  (await as('service', 'select * from public.save_youtube($1::jsonb, $2::jsonb, $3)', [JSON.stringify(channels), JSON.stringify(videos), tidy]))[0];
const wrote = (r) => [r.channels_written, r.videos_written, r.deleted].join();
// Which copy of a row is stored: it moves whenever the row is written, and a lock leaves its mark in xmax.
const stamps = async () => JSON.stringify((await db.query(`select youtube_id k, ctid::text, xmin::text, xmax::text from public.youtube_videos
  union all select id, ctid::text, xmin::text, xmax::text from public.youtube_channels order by 1`)).rows);

// The daily job's list
check((await as('service', 'select public.videos_to_refresh() v'))[0].v.length === 0, 'no videos: an empty list, so the job stops there');
await as(OLD, `insert into public.videos (card_id, youtube_id, added_by) values ('${CARD}', '${A}', '${OLD}'), ('${CARD2}', '${A}', '${OLD}'), ('${CARD}', '${B}', '${OLD}')`);
check((await as('service', 'select public.videos_to_refresh() v'))[0].v.join() === [A, B].join(), 'a video on two entries is asked about once');

// Saving
let r = await save([channel(CH)], [video(A), video(B, { views: null, likes: null })]);
check(wrote(r) === '1,2,0', 'the first save writes everything', r);
let before = await stamps();
r = await save([channel(CH)], [video(A), video(B, { views: null, likes: null })], true);
check(wrote(r) === '0,0,0' && before === await stamps(), 'the same numbers again: no row is written or even locked', r);
r = await save([channel(CH)], [video(A, { views: 5001 }), video(B, { views: null, likes: null })]);
check(wrote(r) === '0,1,0', 'one new number writes one row', r);
r = await save([channel(CH, { subscribers: null })], []);
check(wrote(r) === '1,0,0' && (await as(null, `select subscribers from public.youtube_channels`))[0].subscribers === null, 'a hidden subscriber count is left empty, not 0', r);
check((await as(null, `select likes from public.youtube_videos where youtube_id = '${B}'`))[0].likes === null, 'hidden likes are left empty, not 0');

// Gone and back
r = await save([], [{ youtube_id: A, state: 'gone', title: 'still here?', channel_id: CH }]);
const gone = (await as(null, `select * from public.youtube_videos where youtube_id = '${A}'`))[0];
check(r.videos_written === 1 && gone.state === 'gone' && gone.title === null && gone.channel_id === null && gone.views === null, 'a gone video keeps only its mark', gone);
check((await as('service', 'select public.videos_to_refresh() v'))[0].v.includes(A), 'a gone video is still asked about');
await save([channel(CH)], [video(A)]);
check((await as(null, `select state from public.youtube_videos where youtube_id = '${A}'`))[0].state === 'ok', 'one made public again comes back');

// Tidying
await save([channel(CH2)], [video(C, { channel_id: CH2 })]);
r = await save([], [], true);
check(r.deleted === 0, 'a video being added right now keeps its details', r);
await db.exec(`update public.youtube_videos set changed_at = now() - interval '2 days'`);
r = await save([], [], true);
check(r.deleted === 2 && (await as(null, 'select 1 from public.youtube_videos')).length === 2, 'what no video uses is deleted, its channel too', r);

// Who may do what: signed out, a stranger, and the game's starter
for (const [name, who] of [['signed out', null], ['a stranger', OLD], ['the game’s starter', STARTER]]) {
  const tries = [
    `insert into public.youtube_videos (youtube_id, state) values ('${C}', 'gone')`,
    `update public.youtube_videos set views = 999999`, `delete from public.youtube_videos`,
    `insert into public.youtube_channels (id, name) values ('${CH2}', 'Me')`,
    `update public.youtube_channels set name = 'Me'`, `delete from public.youtube_channels`,
    `select public.save_youtube('[]', '[]')`, `select public.videos_to_refresh()`,
  ];
  const got = [];
  for (const t of tries) got.push(await refused(who, t));
  check(got.every((m) => /permission denied/.test(m ?? '')), `${name}: can't write any of it, or call the server's functions`, got);
  check((await as(who, 'select 1 from public.youtube_videos')).length === 2, `${name}: can read it`);
}

// Lookups
check(/permission denied/.test(await refused(null, 'select public.youtube_lookup()') ?? ''), 'signed out: no lookups');
for (let i = 0; i < 30; i++) await as(OLD, 'select public.youtube_lookup()');
check(/30 new links an hour/.test(await refused(OLD, 'select public.youtube_lookup()') ?? ''), 'the 31st new link in an hour is refused');
check(await refused(STARTER, 'select public.youtube_lookup()') === null, 'someone else still can');
await db.exec(`insert into public.write_log (who, kind) select '00000000-0000-0000-0000-000000000000', 'youtube_lookup_all' from generate_series(1, 1469)`);
check(/Try again tomorrow/.test(await refused(STARTER, 'select public.youtube_lookup()') ?? ''), 'the village stops at 1,500 a day');
