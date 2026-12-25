// Checks 20261231000000_starter_threads.sql (Build 37b): three starters a game, once; everyone reads the pins, nobody writes them.
// Usage: node supabase/tests/starters-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_starter_threads'));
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
for (const f of files.filter((f) => f !== mine)) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const [FOUNDER, STRANGER, STARTER] = [1, 2, 3].map((n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
const q = async (sql) => (await db.query(sql)).rows, sql = readFileSync(join(process.argv[2], mine), 'utf8');
const as = async (uid, text) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
await db.exec(`insert into auth.users (id) values ('${FOUNDER}'), ('${STRANGER}'), ('${STARTER}'); delete from public.games;`);
await db.exec(sql);
is((await q('select 1 from public.pinned_posts')).length === 0, 'without a Founder it posts nothing');
await db.exec(`update public.profiles set is_founder = true where id = '${FOUNDER}';
  insert into public.games (id, title, status, preset) values ('fw', 'A', 'live', 'tactics-rpg'), ('oot', 'B', 'prelaunch', 'tactics-rpg'), ('hid', 'C', 'draft', 'tactics-rpg');`);
await db.exec(sql); await db.exec(sql);
const list = await q(`select m.game_id, m.author_id, m.thread_key = 'post:' || m.id as thread, m.topic_id is not null as topic from public.pinned_posts p join public.chat_messages m on m.id = p.message_id`);
is(list.length === 6 && ['fw', 'oot'].every((g) => list.filter((r) => r.game_id === g).length === 3), 'run twice, three in each game players can see', list);
is(list.every((r) => r.thread && r.topic && r.author_id === FOUNDER), "each is a post with its own thread, the Founder's");
await db.exec(`insert into public.games (id, title, status, preset) values ${['new', 'e', 'f', 'g', 'h'].map((g) => `('${g}g', 'D', 'live', 'tactics-rpg')`).join(', ')}`); await db.exec(sql);
is((await q('select 1 from public.pinned_posts')).length === 21, 'run again, five new games get their own, past ten messages a minute');
is((await as(null, 'select 1 from public.pinned_posts')).length === 21, 'signed out, the pins can be read');
const own = (await as(STARTER, `select public.start_game('Mine', 'Mine', 'PC', '2030-01-01'::date, 'RPG', 'fantasy') as id`))[0].id;
await db.exec(`select set_config('request.jwt.claim.sub', '${STARTER}', false)`);
const [{ id: post }] = await as(STARTER, `insert into public.chat_messages (scope, game_id, author_id, body, topic_id) select 'game', '${own}', '${STARTER}', 'Mine', id from public.chat_topics where scope = 'game' and key = 'help' and game_id is null returning id`);
for (const [who, name] of [[null, 'a visitor'], [STRANGER, 'a stranger'], [STARTER, "a new game's starter"]]) {
  for (const [verb, text] of [['pin', `insert into public.pinned_posts (message_id, key) values (${post}, 'x')`], ['change', `update public.pinned_posts set key = 'x'`], ['unpin', 'delete from public.pinned_posts']]) {
    try { await as(who, text); is(false, `${name} can't ${verb}`); } catch (e) { is(/permission denied/.test(e.message), `${name} can't ${verb}`, e.message); }
  }
}
await db.exec(`delete from public.chat_messages where id = (select min(message_id) from public.pinned_posts)`);
is((await q('select 1 from public.pinned_posts')).length === 20, 'a deleted post takes its pin along');
