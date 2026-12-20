// Checks moderator powers and votes (20261220000000_moderator_powers.sql, launch audit batch B) on an in-memory
// Postgres with the same Supabase-like stubs as start-game-check.mjs. Every check tries the direct table write from
// the browser, as someone who just started a game of their own (and so moderates it), as a voter, and as a stranger.
// Usage: node supabase/tests/powers-check.mjs supabase/migrations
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
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('moderator_powers'))), 'utf8'));
ok('migrations applied, and the moderator-powers SQL runs twice');

const S = '22222222-2222-2222-2222-222222222222', V = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${V}'), ('${X}');`);

const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const refused = async (uid, sql, label) => {
  try { const r = await as(uid, sql); (r.affectedRows ?? 0) === 0 ? ok(label + ' (no rows changed)') : bad(label + ' (it went through)'); }
  catch { ok(label + ' (refused)'); }
};
const one = async (sql) => (await db.query(sql)).rows[0];

// S starts a game, and so moderates it ------------------------------------------------------------------------
const gid = (await as(S, `select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01'::date, 'Metroidvania', 'fantasy') as id`)).rows[0].id;
await db.exec(`
  insert into public.app_pages (game_id, page_key, title, short, position) values ('${gid}', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'heroes', 'people', 'characters', 'Heroes', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('66666666-6666-6666-6666-666666666666', '${gid}', 'heroes', 'ash');
  insert into public.card_revisions (card_id, content, summary) values ('66666666-6666-6666-6666-666666666666', '{"name":"Ash"}', 'Added Ash');
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions where card_id = '66666666-6666-6666-6666-666666666666';
`);

// Games: settings only -----------------------------------------------------------------------------------------
await works(S, `update public.games set title = 'Hollow Spire: Remastered', platform = 'PC, Switch' where id = '${gid}'`, 'the starter still edits game settings');
await refused(S, `update public.games set status = 'live' where id = '${gid}'`, 'the starter cannot launch it without the votes');
await refused(S, `update public.games set popularity = 0 where id = '${gid}'`, 'the starter cannot move it to the top of the front page');
await refused(S, `update public.games set created_by = '${X}' where id = '${gid}'`, 'the starter cannot change who started it');
await refused(S, `delete from public.games where id = '${gid}'`, 'the starter cannot delete the game');
await refused(S, `insert into public.games (id, title, status, preset) values ('sneaky', 'Sneaky', 'live', 'custom')`, 'nobody makes a game without start_game');
await refused(X, `update public.games set title = 'Defaced' where id = '${gid}'`, "a stranger cannot edit someone else's game");
const g = await one(`select status, popularity, title from public.games where id = '${gid}'`);
g.status === 'draft' && g.popularity === 1000 && g.title === 'Hollow Spire: Remastered' ? ok('the game kept its status and place') : bad('game ' + JSON.stringify(g));

// Entries: the publishing functions only ----------------------------------------------------------------------
await refused(S, `delete from public.cards where id = '66666666-6666-6666-6666-666666666666'`, 'the starter cannot delete an entry (and its history)');
await refused(S, `insert into public.card_revisions (card_id, content, summary) values ('66666666-6666-6666-6666-666666666666', '{"name":"Hacked"}', 'x')`, 'the starter cannot write a version by hand');
await refused(S, `update public.card_pointers set updated_by = '${S}' where card_id = '66666666-6666-6666-6666-666666666666'`, 'the starter cannot move the published pointer by hand');
await refused(S, `delete from public.card_pointers where card_id = '66666666-6666-6666-6666-666666666666'`, 'the starter cannot take an entry out by hand');
const revs = (await one(`select count(*)::int as n from public.card_revisions where card_id = '66666666-6666-6666-6666-666666666666'`)).n;
revs === 1 ? ok('the entry and its history are untouched') : bad('revisions ' + revs);

// Blocks and Pages: add and change; never delete what holds entries ------------------------------------------------
await works(S, `update public.game_blocks set title = 'Heroes of the Spire' where game_id = '${gid}' and block_key = 'heroes'`, 'the starter still changes a Block (Set up, Type, arranging)');
await works(S, `insert into public.app_pages (game_id, page_key, title, short, position) values ('${gid}', 'world', 'World', 'World', 1)`, 'the starter still adds a Page');
await works(S, `insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'places', 'world', 'guide', 'Places', 0)`, 'the starter still adds a Block');
await refused(S, `delete from public.game_blocks where game_id = '${gid}' and block_key = 'heroes'`, 'the starter cannot delete a Block (and every entry in it)');
await refused(S, `delete from public.app_pages where game_id = '${gid}' and page_key = 'people'`, 'the starter cannot delete a Page that has Blocks');
await works(S, `insert into public.app_pages (game_id, page_key, title, short, position) values ('${gid}', 'spare', 'Spare', 'Spare', 2)`, 'a Page made for a Block that then fails...');
await works(S, `delete from public.app_pages where game_id = '${gid}' and page_key = 'spare'`, '...can be taken back while it is empty');
await refused(X, `insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'graffiti', 'people', 'guide', 'Graffiti', 9)`, "a stranger cannot add a Block to someone else's game");

// Drafts: decline, remove or reopen; publishing goes through ship_draft -------------------------------------------
await as(S, `insert into public.drafts (id, game_id, block_key, card_id, kind, title, content, author_id, status) values ('77777777-7777-7777-7777-777777777777', '${gid}', 'heroes', '66666666-6666-6666-6666-666666666666', 'fact', 'Ash: class', '{"name":"Ash"}', '${S}', 'open')`);
await refused(S, `update public.drafts set status = 'stable' where id = '77777777-7777-7777-7777-777777777777'`, 'the starter cannot mark their own Draft published by hand');
await refused(S, `update public.drafts set author_id = '${X}' where id = '77777777-7777-7777-7777-777777777777'`, "a moderator cannot change a Draft's author");
await refused(S, `update public.drafts set content = '{"name":"Hacked"}' where id = '77777777-7777-7777-7777-777777777777'`, "a moderator cannot rewrite a Draft");
await refused(S, `update public.drafts set status = 'declined', decided_by = '${X}' where id = '77777777-7777-7777-7777-777777777777'`, 'a decision cannot be signed with someone else');
await works(S, `update public.drafts set status = 'declined', decided_by = '${S}', decline_reason = 'Needs a source' where id = '77777777-7777-7777-7777-777777777777'`, 'a moderator still declines');
await works(S, `update public.drafts set status = 'open', decided_by = null, decided_at = null, decline_reason = null where id = '77777777-7777-7777-7777-777777777777'`, 'and reopens');
await works(S, `select public.ship_draft('77777777-7777-7777-7777-777777777777')`, 'publishing goes through ship_draft as before');
await refused(S, `update public.drafts set status = 'open' where id = '77777777-7777-7777-7777-777777777777'`, 'a published Draft cannot be changed by hand');

// Founding Builder: only for a launched game's app -----------------------------------------------------------------
const fb = (await one(`select count(*)::int as n from public.badge_awards where badge_key = 'founding-builder' and profile_id = '${S}'`)).n;
fb === 0 ? ok('publishing into your own unlaunched game gives no Founding Builder number') : bad('awards ' + fb);
await db.exec(`update public.games set status = 'live' where id = '${gid}'`);
await as(S, `insert into public.drafts (id, game_id, block_key, card_id, kind, title, content, author_id, status) values ('88888888-8888-8888-8888-888888888888', '${gid}', 'heroes', '66666666-6666-6666-6666-666666666666', 'fact', 'Ash: home', '{"name":"Ash","home":"Spire"}', '${S}', 'open')`);
await as(S, `select public.ship_draft('88888888-8888-8888-8888-888888888888')`);
const fb2 = (await one(`select count(*)::int as n from public.badge_awards where badge_key = 'founding-builder' and profile_id = '${S}'`)).n;
fb2 === 1 ? ok('once the game is launched, a change reaching its app earns the number') : bad('awards after launch ' + fb2);

// Votes: a vote changes its value, never where it is --------------------------------------------------------------
await as(V, `insert into public.drafts (id, game_id, block_key, kind, title, content, author_id, status) values ('99999999-9999-9999-9999-999999999999', '${gid}', 'heroes', 'opinion', 'Best hero', '{}', '${V}', 'open')`);
await as(X, `insert into public.drafts (id, game_id, block_key, kind, title, content, author_id, status) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${gid}', 'heroes', 'opinion', 'Worst hero', '{}', '${X}', 'open')`);
await works(V, `insert into public.draft_votes (draft_id, voter_id, value) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${V}', 1)`, "a villager votes on someone else's Draft");
await refused(V, `update public.draft_votes set draft_id = '99999999-9999-9999-9999-999999999999' where voter_id = '${V}'`, 'that vote cannot be moved onto their own Draft');
await works(V, `update public.draft_votes set value = -1 where voter_id = '${V}'`, 'but it can change its mind');
await works(V, `insert into public.draft_votes (draft_id, voter_id, value) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${V}', 1) on conflict (draft_id, voter_id) do update set draft_id = excluded.draft_id, voter_id = excluded.voter_id, value = excluded.value`, "the app's upsert still changes a vote");
const own = (await one(`select count(*)::int as n from public.draft_votes where draft_id = '99999999-9999-9999-9999-999999999999'`)).n;
own === 0 ? ok('no vote ever landed on its own author') : bad('self votes ' + own);

// Credits: only yourself, as the author of your own Draft --------------------------------------------------------
await works(V, `insert into public.draft_credits (draft_id, profile_id, role) values ('99999999-9999-9999-9999-999999999999', '${V}', 'author')`, 'the app still credits the author of a new Draft');
await refused(V, `insert into public.draft_credits (draft_id, profile_id, role) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${V}', 'coauthor')`, "a villager cannot credit themself on someone else's Draft");
await refused(V, `insert into public.draft_credits (draft_id, profile_id, role) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${X}', 'author')`, 'or credit someone else');

// Batch votes: the same rule ---------------------------------------------------------------------------------------
await db.exec(`
  insert into public.draft_batches (id, game_id, block_key, title, source, author_id) values
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '${gid}', 'heroes', 'Heroes sheet', 'My sheet', '${V}'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', '${gid}', 'heroes', 'Other sheet', 'Their sheet', '${X}');
`);
await works(V, `insert into public.batch_votes (batch_id, voter_id, value) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', '${V}', 1)`, "a villager votes on someone else's batch");
await refused(V, `update public.batch_votes set batch_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where voter_id = '${V}'`, 'that vote cannot be moved onto their own batch');
await works(V, `update public.batch_votes set value = -1 where voter_id = '${V}'`, 'but it can change its mind');
