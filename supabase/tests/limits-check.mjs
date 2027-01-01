// Checks the limits and grants of 20261220100000_limits.sql (launch audit batch C) on an in-memory Postgres with the
// same Supabase-like stubs as powers-check.mjs, plus a small stand-in for Supabase Storage (its objects table and
// foldername()), so the picture rules run too. Every check goes in the way the browser does: as anon or a signed-in
// villager, straight at the tables and functions.
// Usage: node supabase/tests/limits-check.mjs supabase/migrations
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

  -- A stand-in for Supabase Storage: enough for the bucket rows, the upload policies and the upload check.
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
  create policy "read pictures" on storage.objects for select using (true);
`);
for (const f of files) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_limits'))), 'utf8'));
// The newest file gave the vote totals more columns, which an older one can't put back over it.
await db.exec(`drop view public.draft_scores, public.batch_scores; drop function public.draft_vote_counts(), public.batch_vote_counts()`);
// The old file alone would undo the newest one's part, so those run again after it, as their headers say.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_private_votes'))), 'utf8'));
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_answers_and_votes'))), 'utf8'));
// The amounts are settings since then, so that file runs again after an older one, as its header says.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_limit_settings'))), 'utf8'));
// ...and the votes that count (20270127000000), itself run twice.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_votes_that_count'))), 'utf8'));
ok('migrations applied, and the limits SQL runs twice');

const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222',
  C = '33333333-3333-3333-3333-333333333333', D = '44444444-4444-4444-4444-444444444444',
  M = '55555555-5555-5555-5555-555555555555';
const CARD = '66666666-6666-6666-6666-666666666666';
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}'), ('${D}'), ('${M}');
  insert into public.moderators (profile_id, game_id) values ('${M}', null);
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'heroes', 'people', 'characters', 'Heroes', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'heroes', 'ash');
  insert into public.card_revisions (card_id, content, summary) values ('${CARD}', '{"name":"Ash"}', 'Added Ash');
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions where card_id = '${CARD}';
`);

const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
/** Refused, and (when `words` is given) with a message that says so in plain words. */
const refused = async (uid, sql, label, words) => {
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { !words || e.message.includes(words) ? ok(label + ' (refused)') : bad(`${label}: refused, but with "${e.message}"`); }
};
const one = async (sql) => (await db.query(sql)).rows[0];
const drafts = (uid, n, extra = '') => `insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status${extra ? ', action' : ''})
  select 'fw', 'heroes', '${CARD}', 'fact', 'Ash ' || i, jsonb_build_object('name', 'Ash', 'note', i), '${uid}', 'open'${extra ? `, '${extra}'` : ''} from generate_series(1, ${n}) i`;

// 1. Drafts: 300 a day, 20 KB ---------------------------------------------------------------------------------------
await works(A, drafts(A, 300), 'a builder sends 300 Drafts in a day');
await refused(A, drafts(A, 1), 'the 301st Draft that day is refused', 'Slow down a little: 300 suggestions a day at most.');
await works(B, drafts(B, 1), 'someone else still sends theirs');
await works(A, `select public.send_batch('fw', 'heroes', 'Heroes sheet', 'My own sheet', '[{"content":{"name":"Mu"},"card":null,"revision":null,"source":null},{"content":{"name":"Io"},"card":null,"revision":null,"source":null}]'::jsonb)`,
  'batch rows keep their own limit and are not counted against the 300');
await works(M, drafts(M, 1001), 'a Village moderator is not counted (1001 in a day)');
await db.exec(`update public.drafts set created_at = now() - interval '25 hours' where author_id = '${A}'`);
await works(A, drafts(A, 1), 'a day later the builder sends again');

const big = (kb) => JSON.stringify({ name: 'Ash', text: 'x'.repeat(kb * 1024) });
await refused(B, `insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status) values ('fw', 'heroes', '${CARD}', 'fact', 'Ash', '${big(21)}', '${B}', 'open')`,
  'a 21 KB Draft is refused', "That's too long to send.");
await works(B, `insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status) values ('fw', 'heroes', '${CARD}', 'fact', 'Ash', '${big(19)}', '${B}', 'open')`,
  'a 19 KB Draft still goes in');
await works(B, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action) values ('fw', 'heroes', 'opinion', 'Heroes setup', '${big(60)}', '${B}', 'open', 'setup')`,
  'a 60 KB map setup still goes in (setups keep 200 KB)');
await refused(B, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action) values ('fw', 'heroes', 'opinion', 'Heroes setup', '${big(201)}', '${B}', 'open', 'setup')`,
  'a 201 KB setup is refused', 'That setup is too big to send.');

// 2. Votes: 120 an hour; a changed vote counts like a new one -------------------------------------------------------
await works(B, `insert into public.draft_votes (draft_id, voter_id, value) select id, '${B}', 1 from public.drafts where author_id = '${A}' order by created_at, title limit 120`,
  'a villager casts 120 votes in an hour');
await refused(B, `insert into public.draft_votes (draft_id, voter_id, value) select id, '${B}', 1 from public.drafts where author_id = '${A}' and id not in (select draft_id from public.draft_votes where voter_id = '${B}') limit 1`,
  'the 121st vote is refused', 'Slow down a little: 120 votes an hour at most.');
const target = (await one(`select id from public.drafts where author_id = '${A}' order by title desc limit 1`)).id;
await as(C, `insert into public.draft_votes (draft_id, voter_id, value) values ('${target}', '${C}', 1)`);
let flips = 0;
try { for (let i = 1; i < 120; i++) { await as(C, `update public.draft_votes set value = ${i % 2 ? -1 : 1} where voter_id = '${C}'`); flips++; } } catch {}
flips === 119 ? ok('changing a vote back and forth counts every change (119 changes after the first vote)') : bad(`only ${flips} changes went through`);
await refused(C, `update public.draft_votes set value = ${120 % 2 ? -1 : 1} where voter_id = '${C}'`, 'the 121st write, a change, is refused', 'Slow down');
let ups = 0;
try { for (let i = 0; i < 120; i++) { await as(D, `insert into public.draft_votes (draft_id, voter_id, value) values ('${target}', '${D}', ${i % 2 ? -1 : 1}) on conflict (draft_id, voter_id) do update set draft_id = excluded.draft_id, voter_id = excluded.voter_id, value = excluded.value`); ups++; } } catch {}
ups === 120 ? ok("the app's upsert counts a change once, not twice (120 upserts)") : bad(`the upsert stopped after ${ups}`);
await refused(D, `insert into public.draft_votes (draft_id, voter_id, value) values ('${target}', '${D}', 1) on conflict (draft_id, voter_id) do update set value = excluded.value`, 'and the 121st upsert is refused', 'Slow down');

await db.exec(`insert into public.draft_batches (id, game_id, block_key, title, source, author_id) values ('77777777-7777-7777-7777-777777777777', 'fw', 'heroes', 'Other sheet', 'Their sheet', '${A}')`);
await as(C, `insert into public.batch_votes (batch_id, voter_id, value) values ('77777777-7777-7777-7777-777777777777', '${C}', 1)`).catch((e) => bad('batch vote: ' + e.message));
let bflips = 0;
try { for (let i = 1; i < 121; i++) { await as(C, `update public.batch_votes set value = ${i % 2 ? -1 : 1} where voter_id = '${C}'`); bflips++; } } catch {}
bflips === 119 ? ok('batch votes have the same 120 an hour') : bad(`batch vote writes allowed: ${bflips + 1}`);

await db.exec(`insert into public.communities (id, game_id, kind, invite, name, pitch, listed_by, status) values ('88888888-8888-8888-8888-888888888888', 'fw', 'discord', 'WeaveFans', 'Weave Fans', 'Co-op every Friday', '${A}', 'waiting'); update public.communities set status = 'live';`);
await as(C, `insert into public.community_votes (community_id, voter_id, value) values ('88888888-8888-8888-8888-888888888888', '${C}', 1)`).catch((e) => bad('community vote: ' + e.message));
let cflips = 0;
try { for (let i = 1; i < 121; i++) { await as(C, `update public.community_votes set value = ${i % 2 ? -1 : 1} where voter_id = '${C}'`); cflips++; } } catch {}
cflips === 119 ? ok('Community votes have the same 120 an hour') : bad(`community vote writes allowed: ${cflips + 1}`);
await db.exec(`update public.write_log set at = now() - interval '61 minutes' where who = '${B}'`);
await works(B, `insert into public.draft_votes (draft_id, voter_id, value) select id, '${B}', 1 from public.drafts where author_id = '${A}' and id not in (select draft_id from public.draft_votes where voter_id = '${B}') limit 1`,
  'an hour later the villager votes again');

// 3. Reports and views ---------------------------------------------------------------------------------------------
await works(B, `insert into public.reports (game_id, card_id, kind, reporter_id) select 'fw', '${CARD}', 'not_quite', '${B}' from generate_series(1, 20)`, '20 "was this right" reports in an hour');
await refused(B, `insert into public.reports (game_id, card_id, kind, reporter_id) values ('fw', '${CARD}', 'not_quite', '${B}')`, 'the 21st is refused', '20 reports an hour');
await works(B, `insert into public.draft_views (draft_id, viewer_key) select id, '${B}' from public.drafts where author_id = '${M}' on conflict do nothing`, 'viewing 1001 Drafts in a day raises no error');
const views = (await one(`select count(*)::int as n from public.draft_views where viewer_key = '${B}'`)).n;
views === 1000 ? ok('but only 1000 of those views are recorded') : bad('views recorded: ' + views);
await as(B, `insert into public.draft_views (draft_id, viewer_key, day) select id, '${B}', current_date - 3 from public.drafts where author_id = '${A}' limit 5 on conflict do nothing`);
const other = (await one(`select count(*)::int as n from public.draft_views where viewer_key = '${B}' and day <> current_date`)).n;
other === 0 ? ok('a view sent for another day is still counted as today, so it cannot get round the cap') : bad('views on other days: ' + other);

// 4. Pictures: 50 a day, in a real game's folder --------------------------------------------------------------------
const upload = (uid, n, folder = 'fw', bucket = 'guide-pictures') => `insert into storage.objects (bucket_id, name)
  select '${bucket}', '${folder}/${uid}/' || gen_random_uuid() || '.png' from generate_series(1, ${n})`;
await works(B, upload(B, 30), '30 guide pictures...');
await works(B, upload(B, 10, 'fw', 'chat-images'), '...10 chat pictures...');
await works(B, upload(B, 10, 'fw', 'map-pictures'), '...and 10 map pictures in a day');
await refused(B, upload(B, 1), 'the 51st picture is refused', '50 pictures a day');
await works(B, `delete from storage.objects where name = (select name from storage.objects where owner_id = '${B}' limit 1)`, 'a villager deletes one of their pictures...');
await refused(B, upload(B, 1, 'fw', 'chat-images'), '...which does not free up the day', '50 pictures a day');
await refused(C, upload(C, 1, 'not-a-game'), 'a picture outside a game folder is refused', "Pictures go in a game's folder.");
await refused(C, `insert into storage.objects (bucket_id, name) values ('guide-pictures', 'fw/${A}/x.png')`, "a picture in someone else's folder is still refused (the upload policy)");
await works(M, upload(M, 60), 'a Village moderator is not counted (60 pictures)');

// 5. Video plays: ranking counts signed-in plays only ---------------------------------------------------------------
await db.exec(`insert into public.videos (id, card_id, youtube_id, added_by) values ('99999999-9999-9999-9999-999999999999', '${CARD}', 'video000001', '${A}');
  update public.videos set status = 'live' where id = '99999999-9999-9999-9999-999999999999';`);
await works(null, `select public.count_video_play('99999999-9999-9999-9999-999999999999', 'made-up-session-1')`, 'a signed-out play is still accepted');
await as(null, `select public.count_video_play('99999999-9999-9999-9999-999999999999', 'made-up-session-2')`);
const stored = (await one(`select count(*)::int as n from public.video_plays`)).n;
stored === 2 ? ok('and stored') : bad('plays stored: ' + stored);
const plays0 = (await as(null, `select plays from public.video_tallies(array['99999999-9999-9999-9999-999999999999']::uuid[])`)).rows[0].plays;
plays0 === 0 ? ok('but signed-out plays never move a video up') : bad('ranked plays: ' + plays0);
await as(C, `select public.count_video_play('99999999-9999-9999-9999-999999999999', null)`);
const plays1 = (await as(null, `select plays from public.video_tallies(array['99999999-9999-9999-9999-999999999999']::uuid[])`)).rows[0].plays;
plays1 === 1 ? ok('a signed-in play counts') : bad('ranked plays after a signed-in play: ' + plays1);

// 6. Grants ----------------------------------------------------------------------------------------------------------
await refused(null, `select public.answer_question('${target}', null, 'x')`, 'signed out, a sign-in function cannot run', 'permission denied');
await refused(null, `select public.ship_draft('${target}')`, 'signed out, ship_draft cannot run', 'permission denied');
await refused(null, `select public.save_tier_list('fw', 'heroes', '[]'::jsonb, null)`, 'signed out, save_tier_list cannot run', 'permission denied');
await works(null, `select * from public.builder_credit('fw', null)`, 'signed out, builder_credit still runs');
await works(null, `select * from public.entry_credit('fw')`, 'signed out, entry_credit still runs');
await works(null, `select public.tier_list_count('fw', 'heroes'), public.tier_list_stamp('fw', 'heroes')`, 'signed out, tier_list_count and tier_list_stamp still run');
await works(null, `select * from public.tier_tallies('fw', 'heroes')`, 'signed out, tier_tallies still runs');
await works(null, `select * from public.community_tallies('fw')`, 'signed out, community_tallies still runs');
await works(null, `select public.is_moderator('fw'), public.is_staff(), public.is_village_moderator()`, 'signed out, the moderator checks still run');
await works(null, `select * from public.draft_scores limit 5`, 'signed out, the Standouts view still reads (wilson_lower, draft_viewer_counts)');
await works(null, `select * from public.drafts limit 5`, 'signed out, Drafts still read (the read policy calls is_moderator)');
await works(null, `select * from public.profile_counts('${A}')`, 'signed out, a public profile still counts');
await works(B, `select * from public.discord_hook_status('fw')`, 'signed in, a sign-in function still runs');
const anon = (await one(`select string_agg(p.proname, ',' order by p.proname) as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)).s.split(',');
const expected = ['batch_vote_counts', 'builder_credit', 'chat_vote_counts', 'community_tallies', 'count_video_play', 'draft_viewer_counts', 'draft_vote_counts', 'entry_credit', 'entry_tiers', 'game_vote_count', 'is_moderator',
  'is_staff', 'is_village_moderator', 'launch_votes', 'profile_counts', 'tier_list_count', 'tier_list_stamp', 'tier_reasons', 'tier_tallies', 'video_tallies', 'vote_weeks', 'wilson_lower'];
JSON.stringify(anon) === JSON.stringify(expected) ? ok('signed out, exactly the 22 read-only functions run') : bad('anon can run: ' + anon.join(', '));
const trig = (await one(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prorettype = 'trigger'::regtype and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`)).n;
trig === 0 ? ok('no trigger function can be called directly') : bad('trigger functions callable: ' + trig);
const lost = (await one(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('ship_draft', 'send_batch', 'save_tier_list', 'answer_question', 'start_game', 'launch_game', 'staff_feed')
    and not has_function_privilege('authenticated', p.oid, 'execute')`)).n;
lost === 0 ? ok('signed-in functions kept their grant') : bad('signed-in functions lost: ' + lost);
const internal = (await one(`select has_function_privilege('authenticated', 'public.count_write(text, uuid, int, interval)', 'execute')
  or has_function_privilege('authenticated', 'public.award_badge(text, uuid, uuid, boolean, timestamptz)', 'execute') as x`)).x;
!internal ? ok('internal functions stay internal (count_write, award_badge)') : bad('an internal function is callable');
await refused(B, `select * from public.write_log`, 'nobody reads the write log from the browser');
await db.exec(`create function public.later_fn() returns int language sql as 'select 1'`);
const later = await one(`select has_function_privilege('anon', 'public.later_fn()', 'execute') as anon, has_function_privilege('authenticated', 'public.later_fn()', 'execute') as authd`);
!later.anon && later.authd ? ok('a function made later runs for signed-in villagers, not signed-out visitors') : bad('new function grants ' + JSON.stringify(later));

// 7. Small fixes -----------------------------------------------------------------------------------------------------
const paths = (await one(`select count(*)::int as n from pg_proc where proname in ('community_link_ok', 'discord_safe', 'game_wiki_ok', 'village_url', 'wilson_lower') and proconfig is null`)).n;
paths === 0 ? ok('the 5 helpers have a fixed search_path') : bad('helpers without a search_path: ' + paths);
const silent = (await one(`select string_agg(proname, ', ') as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and prosrc ~* 'when others then\\s*null'`)).s;
!silent ? ok('no function swallows an error silently') : bad('silent catches left in: ' + silent);
