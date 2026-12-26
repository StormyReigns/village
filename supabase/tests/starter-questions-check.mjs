// Checks 20261231900000_starter_questions.sql (the chat check's Run C): each game's starters get their own words, only while nobody
// has replied, and the test post goes, unless somebody real is in it. Usage: node supabase/tests/starter-questions-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_starter_questions'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8'), sql = read(mine);
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
const q = async (text) => (await db.query(text)).rows;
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
for (const f of files.filter((f) => f < mine)) {
  try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const [FOUNDER, STRANGER] = [1, 2].map((n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`), MADE_UP = '5eed0000-0000-4000-8000-000000000001';
await db.exec(`insert into auth.users (id) values ('${FOUNDER}'), ('${STRANGER}'), ('${MADE_UP}'); delete from public.games;`);
await db.exec(sql);
is(true, 'without a Founder it changes nothing and says so');

await db.exec(`update public.profiles set is_founder = true where id = '${FOUNDER}';
  insert into public.games (id, title, status, preset) values ('fortunes-weave', 'A', 'live', 'tactics-rpg'), ('ocarina-of-time', 'B', 'prelaunch', 'tactics-rpg'), ('later', 'C', 'live', 'tactics-rpg');`);
await db.exec(read(files.find((f) => f.includes('_starter_threads'))));
const starters = () => q(`select m.id, m.game_id, p.key, m.body, m.edited_at is not null as edited from public.pinned_posts p join public.chat_messages m on m.id = p.message_id where p.key like 'start:%' order by p.key`);
const first = await starters(), at = (rows, key) => rows.find((r) => r.key === `start:${key}`);
// One has an answer already, one was reworded by hand.
const say = (who, thread, body, id) => db.exec(`insert into public.chat_messages (${id ? 'id, ' : ''}scope, game_id, author_id, body, thread_key, created_at) ${id ? 'overriding system value ' : ''}
  select ${id ? id + ', ' : ''}m.scope, m.game_id, '${who}', '${body}', '${thread}', now() - interval '1 day' from public.chat_messages m where 'post:' || m.id = '${thread}'`);
await say(STRANGER, `post:${at(first, 'fortunes-weave:help').id}`, 'Save often.');
await say(FOUNDER, `post:${at(first, 'fortunes-weave:builds').id}`, 'Mine is Leda.');
await db.exec(`update public.chat_messages set body = 'My own words' where id = ${at(first, 'ocarina-of-time:help').id}`);
// The test post, the Founder's words under it and two made-up replies.
await db.exec(`insert into public.chat_messages (id, scope, author_id, body, topic_id, created_at) overriding system value
  select 225, 'site', '${FOUNDER}', E'This is a test\\n\\nabc', id, now() - interval '2 days' from public.chat_topics where scope = 'site' and key = 'general'`);
await say(FOUNDER, 'post:225', 'test', 226); await say(MADE_UP, 'post:225', 'Hello', 992);
await db.exec(`insert into public.chat_messages (id, scope, author_id, body, topic_id, created_at) overriding system value
  select 300, 'site', '${FOUNDER}', 'This is a test of another post', id, now() - interval '2 days' from public.chat_topics where scope = 'site' and key = 'general'`);
const up = async () => (await q(`select id from public.chat_messages where removed_at is null and (id in (225, 300) or thread_key = 'post:225') order by id`)).map((r) => Number(r.id));

await say(STRANGER, 'post:225', 'I am real', 227);
await db.exec(sql);
is((await up()).join() === '225,226,227,300,992', 'with a real reply in it, the test post stays', await up());
await db.exec(`update public.chat_messages set removed_at = now(), removed_by = author_id where id = 227`);
await db.exec(sql);
const then = await starters();
is((await up()).join() === '300', 'the test post and what was under it are hidden, and no other post', await up());
is((await q(`select 1 from public.chat_messages where id in (225, 226, 992) and removed_by = author_id`)).length === 3, 'hidden, not deleted');
is((await q(`select 1 from public.chat_messages where removed_at is not null and removed_by <> author_id`)).length === 0, "nothing in the staff's log of hidden messages");

const changed = then.filter((r) => r.body !== 'My own words' && r.body !== at(first, r.key.slice(6)).body).map((r) => r.key.slice(6));
is(changed.join() === 'fortunes-weave:builds,fortunes-weave:story,ocarina-of-time:builds,ocarina-of-time:story', 'the untouched ones ask their own question, also with only the Founder in them', changed);
is(at(then, 'fortunes-weave:help').body === at(first, 'fortunes-weave:help').body, 'one somebody answered keeps its words');
is(at(then, 'ocarina-of-time:help').body === 'My own words', 'one reworded by hand keeps its words');
is(then.filter((r) => r.game_id === 'later').every((r) => r.body === at(first, r.key.slice(6)).body), "another game's are left alone");
is(then.every((r) => String(r.id) === String(at(first, r.key.slice(6)).id)), 'the same posts and pins, only reworded');
const edits = JSON.stringify(await starters());
await db.exec(sql);
is(JSON.stringify(await starters()) === edits, 'run again, nothing changes');

// Everything untouched: six different questions.
await db.exec(`delete from public.chat_messages where scope = 'game'`);
await db.exec(read(files.find((f) => f.includes('_starter_threads'))));
await db.exec(read(files.find((f) => f.includes('_pins_and_saves'))));
const out = (await db.exec(sql)).at(-1).rows.filter((r) => r.game_id !== 'later');
is(out.length === 6 && out.every((r) => r.only_here && r.test_post_gone), 'its own readout: six questions, none twice, the test post gone', out);
