// Checks profile_counts (20261219100000_profile_counts.sql) on an in-memory Postgres with the same
// Supabase-like stubs as schema-check.mjs: totals past 500 Drafts, active weeks across Drafts, votes and
// chat, per-game counts, and that it counts only what the reader may see.
// Usage: node supabase/tests/profile-counts-check.mjs supabase/migrations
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
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('profile_counts'))), 'utf8'));
// The newest file gave the vote totals more columns, which an older one can't put back over it.
await db.exec(`drop view public.draft_scores, public.batch_scores; drop function public.draft_vote_counts(), public.batch_vote_counts()`);
// The old file alone would undo the newest one's part, so that runs again after it, as in 20261230300000_private_votes.sql.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_private_votes'))), 'utf8'));
// ...and the votes that count (20270127000000), itself run twice.
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_votes_that_count'))), 'utf8'));
ok('migrations applied, and the counts SQL runs twice');

const MATT = '11111111-1111-1111-1111-111111111111', MIRA = '22222222-2222-2222-2222-222222222222';
// 563 Drafts over 3 weeks: 540 in the app (500 in Fortune's Weave, 40 in Ocarina), 20 open, 3 removed.
// Plus 7 votes in a 4th week and a chat message in a 5th (and a removed one in a 6th, which doesn't count).
await db.exec(`
  insert into auth.users (id) values ('${MATT}'), ('${MIRA}');
  insert into public.moderators (profile_id, game_id) values ('${MATT}', null);
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'live', 'tactics-rpg');
  insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, created_at)
  select case when i <= 500 or i > 540 then 'fw' else 'oot' end, 'units', 'fact', 'Draft ' || i, '{}', '${MATT}',
         case when i <= 540 then 'stable' when i <= 560 then 'open' else 'removed' end,
         timestamptz '2026-11-02 12:00Z' + ((i % 3) * interval '7 days')
  from generate_series(1, 563) i;
  insert into public.drafts (game_id, block_key, kind, title, content, author_id, status) values ('fw', 'units', 'fact', 'Mira''s', '{}', '${MIRA}', 'open');
  insert into public.draft_votes (draft_id, voter_id, value, created_at)
  select id, '${MATT}', 1, timestamptz '2026-11-30 12:00Z' from public.drafts where author_id = '${MIRA}';
  insert into public.chat_messages (game_id, author_id, body, created_at) values ('fw', '${MATT}', 'Hello', timestamptz '2026-12-07 12:00Z');
  insert into public.chat_messages (game_id, author_id, body, created_at, removed_at) values ('fw', '${MATT}', 'Gone', timestamptz '2026-12-14 12:00Z', now());
`);

const as = async (role, uid, sql) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return (await db.query(sql)).rows[0]; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};

const seen = (await as('anon', null, `select public.profile_counts('${MATT}') as c`)).c;
seen.harvests === 540 ? ok('changes in the app count past 500 (540)') : bad('harvests ' + seen.harvests);
seen.drafts === 560 ? ok('Drafts in all: 560, without the 3 removed ones a visitor can\'t see') : bad('drafts ' + seen.drafts);
seen.votes === 1 ? ok('votes cast are counted') : bad('votes ' + seen.votes);
seen.weeks === 5 ? ok('active weeks: 3 with Drafts, 1 with a vote, 1 with chat (a removed message doesn\'t count)') : bad('weeks ' + seen.weeks);
seen.games?.fw?.harvests === 500 && seen.games?.oot?.harvests === 40 && seen.games?.fw?.started === 520
  ? ok('per game: harvests and Drafts started') : bad('games ' + JSON.stringify(seen.games));

const mod = (await as('authenticated', MATT, `select public.profile_counts('${MATT}') as c`)).c;
mod.drafts === 563 ? ok('a moderator, who can see removed Drafts, counts them too') : bad('moderator drafts ' + mod.drafts);

const none = (await as('anon', null, `select public.profile_counts('33333333-3333-3333-3333-333333333333') as c`)).c;
none.harvests === 0 && none.weeks === 0 && JSON.stringify(none.games) === '{}' ? ok('someone with nothing yet gets zeros') : bad('empty ' + JSON.stringify(none));
