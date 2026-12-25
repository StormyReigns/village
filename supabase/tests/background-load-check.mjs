// Checks 20261231600000_background_load.sql: an idle discord_flush touches nothing, posts and answers still work, a test
// goes out at once, strangers can run neither, the timers are replaced (never doubled), the timers' log is trimmed to 3
// days, and only chat_answers leaves the live tables. pg_net and pg_cron are stand-ins: nothing is sent.
// Usage: node supabase/tests/background-load-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_background_load'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8');
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
const q = async (text) => (await db.query(text)).rows;

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, instance_id uuid, aud text, role text, email text, encrypted_password text,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text, raw_app_meta_data jsonb,
    raw_user_meta_data jsonb default '{}', banned_until timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create publication supabase_realtime;
  create schema net;
  create table net.sent (id bigint generated always as identity primary key, url text, body jsonb);
  create table net._http_response (id bigint primary key, status_code int, error_msg text, timed_out boolean);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql as $$ insert into net.sent (url, body) values (url, body) returning id $$;
  -- pg_cron: present, and scheduling a name again replaces it.
  create schema cron;
  create table cron.job (jobname text primary key, schedule text, command text);
  create table cron.job_run_details (runid int, start_time timestamptz, end_time timestamptz);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
    insert into cron.job values (n, s, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command; select 1::bigint $$;
  set allow_system_table_mods = on;
  insert into pg_extension (oid, extname, extowner, extnamespace, extrelocatable, extversion) values (99999, 'pg_cron', 10, 11, false, '1');
`);
const run = async (f) => { try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);
const live = async () => (await q(`select tablename as t from pg_publication_tables where pubname = 'supabase_realtime' order by 1`)).map((r) => r.t);
const liveBefore = await live(), jobsBefore = await q('select jobname, schedule from cron.job order by 1');
is(liveBefore.length === 12, 'before: 12 live tables', liveBefore);
is(jobsBefore.length === 3, 'before: three timers', jobsBefore);
await run(mine); await run(mine);
const readout = (await q(read(mine).split('-- 6. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

// Timers and live tables
const jobs = Object.fromEntries((await q('select * from cron.job')).map((j) => [j.jobname, j]));
is(Object.keys(jobs).sort().join() === 'village-cron-log-cleanup,village-discord-flush,village-forum-lines,village-market-day'
  && jobs['village-discord-flush'].schedule === '*/2 * * * *', 'four timers, Discord every 2 minutes', Object.values(jobs));
is((await live()).join() === liveBefore.filter((t) => t !== 'chat_answers').join(), 'only chat_answers leaves the live tables', await live());
await db.exec(`insert into cron.job_run_details values (1, now() - interval '4 days', now() - interval '4 days'), (2, now() - interval '4 days', null),
  (3, now() - interval '2 days', now() - interval '2 days'), (4, now(), null), (5, null, null)`);
await db.exec(jobs['village-cron-log-cleanup'].command);
is((await q('select runid from cron.job_run_details order by 1')).map((r) => r.runid).join() === '3,4,5', 'the log keeps the last 3 days', await q('select * from cron.job_run_details'));

// Discord
const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`, [MOD, VIL] = [id(1), id(2)];
for (const u of [MOD, VIL]) await db.exec(`insert into auth.users (id) values ('${u}')`);
await db.exec(`insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg') on conflict do nothing;
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'fw')`);
const as = async (who, text) => {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
};
const refused = async (who, text, m, why) => { try { await as(who, text); is(false, m + ': allowed'); } catch (e) { is(e.message.includes(why), m, e.message); } };
const flush = async () => (await q('select public.discord_flush() as n'))[0].n;
const sent = async () => (await q('select count(*)::int as n from net.sent'))[0].n;
for (const [who, name] of [[null, 'a visitor'], [VIL, 'a villager'], [MOD, 'a moderator']]) await refused(who, 'select public.discord_flush()', `${name} can't run the sender`, 'permission denied');
await refused(null, `select public.discord_send_test('fw')`, 'a visitor can\'t send a test', 'permission denied');
await refused(VIL, `select public.discord_send_test('fw')`, 'nor can a villager', 'Only this game');

// Idle: an old sent line would be cleared if it did any work at all.
await as(MOD, `select public.set_discord_hook('fw', 'https://discord.com/api/webhooks/123456789012345678/${'a'.repeat(68)}')`);
await db.exec(`insert into public.discord_outbox (game_id, kind, line, sent_at) values ('fw', 'published', 'old', now() - interval '31 days')`);
const old = async () => (await q(`select count(*)::int as n from public.discord_outbox where line = 'old'`))[0].n;
is(await flush() === 0 && await old() === 1, 'with nothing waiting it stops before any work');

await as(MOD, `select public.discord_send_test('fw')`);
is(await sent() === 1, 'a test goes out as it\'s asked for, without the timer', await sent());
is(await flush() === 0 && await sent() === 1, 'and only once');
await db.exec(`insert into net._http_response (id, status_code) select request_id, 200 from public.discord_sends`);
await flush();
is((await q(`select last_sent_at is not null as x from public.discord_hooks`))[0].x && (await q('select bool_and(checked) as x from public.discord_sends'))[0].x, 'Discord\'s answer is still read with nothing waiting');

await db.exec(`insert into public.discord_outbox (game_id, kind, line) values ('fw', 'published', 'one'), ('fw', 'published', 'two')`);
is(await flush() === 0, 'published lines wait for 10 quiet minutes');
await db.exec(`update public.discord_outbox set created_at = now() - interval '11 minutes' where sent_at is null`);
is(await flush() === 1 && (await q('select body from net.sent order by id desc limit 1'))[0].body.embeds[0].description === 'one\ntwo', 'then go out in one post');

// A dead link: its lines wait for a new one, and don't keep the sender busy.
await db.exec(`insert into net._http_response (id, status_code) select request_id, 404 from public.discord_sends where not checked`);
await flush();
await db.exec(`insert into public.discord_outbox (game_id, kind, line, created_at) values ('fw', 'published', 'later', now() - interval '1 day');
  insert into public.discord_outbox (game_id, kind, line, sent_at) values ('fw', 'published', 'old', now() - interval '31 days')`);
is((await q('select status from public.discord_hooks'))[0].status === 'broken' && await flush() === 0 && await old() === 1, 'a line waiting on a dead link is no work');
await as(MOD, `select public.set_discord_hook('fw', 'https://discord.com/api/webhooks/123456789012345678/${'b'.repeat(68)}')`);
is(await flush() === 1 && await old() === 0, 'and goes out once the link is replaced');

// A test still counts when sending fails: the timer takes it.
await db.exec(`update public.discord_outbox set created_at = now() - interval '5 minutes' where kind = 'test'; alter table net.sent add constraint down check (false) not valid`);
await as(MOD, `select public.discord_send_test('fw')`);
await db.exec('alter table net.sent drop constraint down');
const n = await sent();
is(await flush() === 1 && await sent() === n + 1, 'a test that fails to send is left to the timer');
