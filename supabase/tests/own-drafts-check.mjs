// Checks 20261220200000_own_drafts.sql (Build 15): "Show in my app" rows are each player's own, and only a Draft's
// author can replace or withdraw it, only while it waits. Same in-memory Postgres and Supabase-like stubs as
// limits-check.mjs. Every check goes in the way the browser does: as anon or a signed-in villager, straight at the
// tables and functions.
// Usage: node supabase/tests/own-drafts-check.mjs supabase/migrations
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
const mine = files.find((f) => f.includes('_own_drafts'));
await db.exec(readFileSync(join(process.argv[2], mine), 'utf8'));
ok('migrations applied, and the own-drafts SQL runs twice');
const readout = (await db.query(readFileSync(join(process.argv[2], mine), 'utf8').split('-- 4. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
const off = Object.entries(readout).filter(([, v]) => v !== true).map(([k]) => k);
off.length ? bad('readout not all true: ' + off.join(', ')) : ok(`its readout says true on all ${Object.keys(readout).length} lines`);

// A writes Drafts; B and C play; M moderates the game; V is a Village moderator.
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222',
  C = '33333333-3333-3333-3333-333333333333', M = '55555555-5555-5555-5555-555555555555';
const CARD = '66666666-6666-6666-6666-666666666666';
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}'), ('${M}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw');
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'heroes', 'people', 'characters', 'Heroes', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'heroes', 'ash');
  insert into public.card_revisions (card_id, content, summary) values ('${CARD}', '{"name":"Ash","sections":[],"categories":{}}', 'Added Ash');
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions where card_id = '${CARD}';
`);
const BASE = (await db.query(`select id from public.card_revisions where card_id = '${CARD}'`)).rows[0].id;

const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const refused = async (uid, sql, label, words) => {
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { !words || e.message.includes(words) ? ok(label + ' (refused)') : bad(`${label}: refused, but with "${e.message}"`); }
};
const one = async (sql) => (await db.query(sql)).rows[0];
const count = async (sql) => Number((await one(sql)).n);
/** A Draft by `who` on Ash, as the app sends one; returns its id. */
const send = async (who, extra = {}) => {
  const cols = { game_id: "'fw'", block_key: "'heroes'", card_id: `'${CARD}'`, base_revision_id: BASE, kind: "'fact'", title: "'Ash'",
    content: `'{"name":"Ash","description":"Brave."}'`, author_id: `'${who}'`, status: "'open'", ...extra };
  return (await as(who, `insert into public.drafts (${Object.keys(cols).join(', ')}) values (${Object.values(cols).join(', ')}) returning id`)).rows[0].id;
};

// 1. "Show in my app": each player's own rows -----------------------------------------------------------------------
const d1 = await send(A);
await works(A, `insert into public.draft_shows (draft_id, player_id) values ('${d1}', '${A}')`, "the author shows their own update in their app");
await works(B, `insert into public.draft_shows (draft_id, player_id) values ('${d1}', '${B}')`, 'a player shows an update in their app');
(await count(`select count(*) as n from public.draft_shows`)) === 2 ? ok('both rows are there') : bad('rows: ' + await count(`select count(*) as n from public.draft_shows`));
const seen = (await as(C, `select * from public.draft_shows`)).rows.length;
seen === 0 ? ok("a stranger reads nobody else's rows") : bad(`a stranger read ${seen} rows`);
const own = (await as(B, `select player_id from public.draft_shows`)).rows;
own.length === 1 && own[0].player_id === B ? ok('a player reads only their own row') : bad('B read ' + JSON.stringify(own));
await refused(C, `insert into public.draft_shows (draft_id, player_id) values ('${d1}', '${B}')`, 'a stranger adds a row for someone else', 'row-level security');
await as(C, `delete from public.draft_shows where player_id = '${B}'`);
(await count(`select count(*) as n from public.draft_shows where player_id = '${B}'`)) === 1 ? ok("a stranger can't take someone else's row away") : bad("C deleted B's row");
await refused(B, `update public.draft_shows set created_at = now() - interval '1 year'`, 'nobody changes a row (no update)', 'permission denied');
await refused(null, `select * from public.draft_shows`, 'signed out, the table is closed', 'permission denied');
await refused(null, `insert into public.draft_shows (draft_id, player_id) values ('${d1}', '${B}')`, 'signed out, nothing is added', 'permission denied');
await works(B, `delete from public.draft_shows where draft_id = '${d1}' and player_id = '${B}'`, 'a player unticks their own');
await works(B, `insert into public.draft_shows (draft_id, player_id) values ('${d1}', '${B}')`, '...and ticks it again');
const declined = await send(A);
await db.exec(`update public.drafts set status = 'declined' where id = '${declined}'`);
await refused(B, `insert into public.draft_shows (draft_id, player_id) values ('${declined}', '${B}')`, 'a turned-down update cannot be shown', 'row-level security');

// Limits: 200 ticks an hour, ticking on and off counting each time.
await db.exec(`insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status)
  select 'fw', 'heroes', '${CARD}', 'fact', 'Ash ' || i, '{"name":"Ash"}', '${A}', 'open' from generate_series(1, 210) i`);
await works(C, `insert into public.draft_shows (draft_id, player_id) select id, '${C}' from public.drafts where title like 'Ash %' order by title limit 200`, '200 ticks in an hour');
await refused(C, `insert into public.draft_shows (draft_id, player_id) select id, '${C}' from public.drafts where title like 'Ash %' and id not in (select draft_id from public.draft_shows where player_id = '${C}') limit 1`,
  'the 201st is refused', 'Slow down a little: 200 an hour at most.');
await as(C, `delete from public.draft_shows where player_id = '${C}'`);
await refused(C, `insert into public.draft_shows (draft_id, player_id) select id, '${C}' from public.drafts where title like 'Ash %' limit 1`,
  'unticking and ticking again still counts', 'Slow down');
await db.exec(`update public.write_log set at = now() - interval '61 minutes' where who = '${C}'`);
await works(C, `insert into public.draft_shows (draft_id, player_id) select id, '${C}' from public.drafts where title like 'Ash %' limit 1`, 'an hour later they tick again');
const stamped = await one(`select created_at > now() - interval '1 minute' as fresh from public.draft_shows where player_id = '${C}' limit 1`);
stamped.fresh ? ok('a row is dated when it arrives') : bad('created_at was not stamped');

// 2. Replace: only the author, only while it waits --------------------------------------------------------------------
await as(B, `insert into public.draft_votes (draft_id, voter_id, value) values ('${d1}', '${B}', 1)`);
await as(C, `insert into public.draft_votes (draft_id, voter_id, value) values ('${d1}', '${C}', -1)`);
const v2 = `'{"name":"Ash the Brave","description":"Braver.","flag":"unconfirmed"}'::jsonb`;
await refused(B, `select public.own_draft('${d1}', 'replace', ${v2})`, 'another player replaces it', 'Only the player who sent this update can change it.');
await refused(M, `select public.own_draft('${d1}', 'replace', ${v2})`, "the game's moderator replaces it", 'Only the player who sent');
await refused(null, `select public.own_draft('${d1}', 'replace', ${v2})`, 'signed out, the function is closed', 'permission denied');
await works(A, `select public.own_draft('${d1}', 'replace', ${v2})`, 'the author sends a new version');
const after = await one(`select id, title, content ->> 'description' as said, base_revision_id as base, status, theory from public.drafts where id = '${d1}'`);
after.said === 'Braver.' && after.title === 'Ash the Brave' && after.status === 'open' ? ok('the same Draft holds the new version and its new title, still waiting') : bad('after replace: ' + JSON.stringify(after));
Number(after.base) === Number(BASE) ? ok('the version it was written on is kept') : bad('base became ' + after.base);
after.theory === true ? ok('its "not confirmed yet" mark follows the new version') : bad('theory not updated');
(await count(`select count(*) as n from public.draft_votes where draft_id = '${d1}'`)) === 0 ? ok('its votes are cleared') : bad('votes left after replace');
const shows = (await db.query(`select player_id from public.draft_shows where draft_id = '${d1}'`)).rows.map((r) => r.player_id);
shows.length === 1 && shows[0] === A ? ok("other players' ticks go with them; the author's stays") : bad('shows after replace: ' + JSON.stringify(shows));
const note = await one(`select body, kind, event ->> 'type' as type, linked_draft_id from public.chat_messages where linked_draft_id = '${d1}' order by id desc limit 1`);
note?.kind === 'system' && note.type === 'replaced' ? ok(`the talk says so: "${note.body}"`) : bad('no note: ' + JSON.stringify(note));
const was = await one(`select event -> 'was' ->> 'description' as said from public.chat_messages where linked_draft_id = '${d1}' and event ->> 'type' = 'replaced' order by id limit 1`);
was?.said === 'Brave.' ? ok('and keeps the version it replaced') : bad('old version not kept: ' + JSON.stringify(was));
await refused(A, `select public.own_draft('${d1}', 'replace', '{"name":"  "}'::jsonb)`, 'a version with no name', 'Names can be 1 to 120 characters.');
await refused(A, `select public.own_draft('${d1}', 'replace', '${JSON.stringify({ name: 'Ash', text: 'x'.repeat(21 * 1024) })}'::jsonb)`, 'a 21 KB version', "That's too long to send.");
await refused(A, `select public.own_draft('${d1}', 'replace', '[1,2]'::jsonb)`, 'something that is not an entry', 'Send the new version.');
await refused(A, `select public.own_draft('${d1}', 'rename', null)`, 'an unknown action', 'Say withdraw or replace.');
await refused(A, `update public.drafts set content = '{"name":"Sneaky"}' where id = '${d1}'`, 'the author still cannot write the table straight', 'permission denied');

const removal = await send(A, { action: "'remove'" });
await refused(A, `select public.own_draft('${removal}', 'replace', ${v2})`, 'a request to remove an entry is not replaced', 'Only a fix or a new entry can be replaced.');
await db.exec(`insert into public.draft_batches (id, game_id, block_key, title, source, author_id) values ('77777777-7777-7777-7777-777777777777', 'fw', 'heroes', 'Sheet', 'My sheet', '${A}')`);
// A sheet's row, as send_batch writes it.
const row = (await db.query(`insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status, batch_id) values ('fw', 'heroes', '${CARD}', 'fact', 'Ash', '{"name":"Ash"}', '${A}', 'open', '77777777-7777-7777-7777-777777777777') returning id`)).rows[0].id;
await refused(A, `select public.own_draft('${row}', 'withdraw')`, 'a row of a sheet is not withdrawn on its own', 'Change the sheet instead.');
await refused(A, `select public.own_draft('${declined}', 'withdraw')`, 'a turned-down update cannot be withdrawn', 'already been decided');
const approved = await send(A);
await db.exec(`update public.drafts set status = 'approved', decided_by = '${M}' where id = '${approved}'`);
await refused(A, `select public.own_draft('${approved}', 'replace', ${v2})`, 'an update a moderator approved cannot be replaced', 'already been decided');

// Limits: 300 new versions a day.
const busy = await send(A);
let n = 0;
// One new version was sent above, so 299 more make 300.
try { for (let i = 0; i < 299; i++) { await as(A, `select public.own_draft('${busy}', 'replace', '{"name":"Ash","note":${i}}'::jsonb)`); n++; } } catch (e) { bad('stopped early: ' + e.message); }
n === 299 ? ok('300 new versions in a day') : bad(`only ${n + 1}`);
await refused(A, `select public.own_draft('${busy}', 'replace', '{"name":"Ash"}'::jsonb)`, 'the 301st is refused', "That's a lot of changes for one day.");

// 3. Withdraw -----------------------------------------------------------------------------------------------------------
const d2 = await send(A);
await as(B, `insert into public.draft_votes (draft_id, voter_id, value) values ('${d2}', '${B}', 1)`);
await refused(B, `select public.own_draft('${d2}', 'withdraw')`, 'another player withdraws it', 'Only the player who sent');
await works(A, `select public.own_draft('${d2}', 'withdraw')`, 'the author withdraws it');
const gone = await one(`select status, decided_by from public.drafts where id = '${d2}'`);
gone.status === 'withdrawn' && gone.decided_by === A ? ok('it is withdrawn, by its author') : bad('after withdraw: ' + JSON.stringify(gone));
const talk = await one(`select event ->> 'type' as type from public.chat_messages where linked_draft_id = '${d2}' order by id desc limit 1`);
talk?.type === 'withdrawn' ? ok('the talk says it was withdrawn') : bad('no withdraw note');
(await as(C, `select id from public.drafts where id = '${d2}'`)).rows.length === 1 ? ok('it stays readable, with its talk') : bad('withdrawn Draft hidden');
await refused(A, `select public.own_draft('${d2}', 'replace', ${v2})`, 'a withdrawn update cannot be replaced', 'already been decided');
await refused(A, `select public.own_draft('${d2}', 'withdraw')`, 'nor withdrawn twice', 'already been decided');
await refused(M, `update public.drafts set status = 'open', decided_by = null, decided_at = null where id = '${d2}'`, "the game's moderator cannot reopen it", 'Its author withdrew this update.');
await refused(M, `update public.drafts set status = 'declined', decided_by = '${M}' where id = '${d2}'`, 'nor decline it', 'Its author withdrew this update.');
await refused(M, `select public.ship_draft('${d2}')`, 'nor publish it', 'already been decided');
await refused(B, `insert into public.draft_shows (draft_id, player_id) values ('${d2}', '${B}')`, 'nobody shows a withdrawn update', 'row-level security');
await works(M, `update public.drafts set status = 'removed', decided_by = '${M}', decided_at = now() where id = '${d2}'`, 'a moderator can still remove it, to hide it');

// 4. Nothing else moved -------------------------------------------------------------------------------------------------
await as(B, `update public.drafts set status = 'withdrawn' where id = '${d1}'`).catch(() => {});
(await one(`select status from public.drafts where id = '${d1}'`)).status === 'open' ? ok("nobody withdraws someone else's by writing the table") : bad('B changed the status');
await refused(M, `update public.drafts set status = 'withdrawn', decided_by = '${M}' where id = '${d1}'`, 'a moderator cannot mark one withdrawn either', 'Publish a Draft with the Publish button.');
