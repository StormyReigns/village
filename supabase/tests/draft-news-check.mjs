// Checks the note an author gets when their update is decided (20270119000000_draft_news_trigger.sql) on an in-memory Postgres: who hears
// what, that nobody else does, and that no direct write by a player sends one.
// Usage: node supabase/tests/draft-news-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270119000000_draft_news_trigger.sql';
const ok = (m) => console.log('  ok   ' + m), bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const is = (yes, m, more) => (yes ? ok(m) : bad(`${m} ${JSON.stringify(more)}`));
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
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1).rows?.[0]; } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, MOD, S] = [1, 2, 3, 4].map(id);
await db.exec(`
  insert into auth.users (id, raw_user_meta_data) values ('${A}', '{"full_name":"Ana"}'), ('${B}', '{"full_name":"Ben"}'), ('${MOD}', '{}'), ('${S}', '{}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'fw');
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'classes', 'Classes', 'Classes', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'classes', 'Classes', 'classes', 'classes');
  select set_config('request.jwt.claim.sub', '${S}', false);
  select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01'::date, 'Metroidvania', 'fantasy');
  select set_config('request.jwt.claim.sub', '', false);
`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return (await db.query(sql)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const rows = async (sql) => (await db.query(sql)).rows;
const news = (who) => rows(`select type, payload from public.inbox where type like 'draft_%'${who ? ` and profile_id = '${who}'` : ''} order by id`);
const draft = async (who, name, more = {}) => (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id${more.card ? ', card_id, base_revision_id' : ''})
  values ('fw', 'classes', 'fact', '${name}', '{"name":"${name}","sections":[],"categories":{}}', '${who}'${more.card ? `, '${more.card}', ${more.rev}` : ''}) returning id`))[0].id;
const ship = (d) => as(MOD, `select public.ship_draft('${d}')`);
const decline = (d) => as(MOD, `update public.drafts set status = 'declined', decided_by = '${MOD}', decided_at = now(), decline_reason = 'Needs a source' where id = '${d}'`);

console.log('Running it');
await ship(await draft(A, 'Long ago'));
is(!(await news()).length, 'without it, nobody hears about a published update', await news());
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r.trigger_in_place === true && r.players_cannot_call_it === true, `${when}: the readout says both are true`, r); }
is(!(await news()).length, 'updates decided before it send nothing');
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('Who hears');
const d1 = await draft(A, 'Myrmidon');
await ship(d1);
{ const n = await news(A); is(n.length === 1 && n[0].type === 'draft_published' && n[0].payload.draft === d1 && n[0].payload.fresh === true && n[0].payload.entry === 'Myrmidon' && n[0].payload.page === 'classes', 'a new entry published: its author hears, once, with where it is', n); }
const card = (await rows(`select card_id, (select revision_id from public.card_pointers p where p.card_id = d.card_id and channel = 'stable') rev from public.drafts d where id = '${d1}'`))[0];
await ship(await draft(B, 'Myrmidon', { card: card.card_id, rev: card.rev }));
{ const n = await news(B); is(n.length === 1 && n[0].type === 'draft_published' && n[0].payload.fresh === undefined, 'a fix published: its author hears, not marked new', n); }
is((await news(A)).length === 1, '...and the entry’s first author doesn’t hear about someone else’s fix');
await decline(await draft(A, 'Thief'));
{ const n = (await news(A)).at(-1); is(n.type === 'draft_declined' && n.payload.reason === 'Needs a source', 'one not added: its author hears why', n); }
await ship(await draft(MOD, 'Lord'));
is(!(await news(MOD)).length, 'publishing your own sends you nothing');
const batch = (await as(A, `select public.send_batch('fw', 'classes', 'From a sheet', 'A sheet', '${JSON.stringify([{ title: 'Archer', content: { name: 'Archer', sections: [], categories: {} } }])}'::jsonb) id`))[0].id;
const before = (await news(A)).length;
await as(MOD, `select public.ship_batch('${batch}')`);
{ const all = await rows(`select type from public.inbox where profile_id = '${A}' and type = 'batch_published'`); is((await news(A)).length === before && all.length === 1, 'rows sent together: the one note they had, none per row', [await news(A), all]); }

console.log('Direct writes');
const waiting = await draft(A, 'Cavalier'), had = (await news()).length;
for (const [who, name] of [[null, 'signed out'], [B, 'a stranger'], [A, 'the author'], [S, 'a new game’s starter']]) {
  for (const sql of [`update public.drafts set status = 'stable', decided_by = '${MOD}' where id = '${waiting}'`, `update public.drafts set status = 'declined', decided_by = '${MOD}' where id = '${waiting}'`,
    `insert into public.inbox (profile_id, type) values ('${A}', 'draft_published')`, `select public.inbox_draft_decided()`]) await as(who, sql).catch(() => {});
  is((await news()).length === had && (await rows(`select status from public.drafts where id = '${waiting}'`))[0].status === 'open', `${name}: can’t decide an update or send a note directly`);
}
