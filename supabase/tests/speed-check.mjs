// Checks 20261228000000_database_speed.sql: every rule says what it said before (only auth.uid() is wrapped), everyone reads,
// changes and deletes exactly the same rows on every table as before it, every link between tables has an index, the three
// tables have a primary key, and it stops without changing anything when a row is there twice.
// Usage: node supabase/tests/speed-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_database_speed'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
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
const run = async (f) => { try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);
// Like the live database on 2026-12-24: 20261124000000_inbox_news.sql was never run, and tier_removed_reasons isn't there.
await db.exec(`drop index if exists public.chat_author_idx; drop index if exists public.votes_voter_idx;
  drop table if exists public.inbox_marks; drop table if exists public.tier_removed_reasons;`);

// A writes, B is a stranger, M moderates 'fw', V is Village-wide, S starts a game of their own (and so moderates only that).
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, M, V, S] = [1, 2, 3, 4, 5].map(id), [CARD, DRAFT, HIDDEN, LIST, SHARED, QUESTION, VIDEO] = ['a', 'b', 'c', 'd', 'e', 'f', '9'].map(id);
const people = { visitor: null, author: A, stranger: B, moderator: M, 'Village-wide moderator': V, 'new game starter': S };
const q = async (text) => (await db.query(text)).rows;
// Everything a person tries is taken back, so each try starts from the same rows.
const attempt = async (who, text) => {
  let out;
  await db.transaction(async (tx) => {
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
    try { const r = await tx.query(text); out = { rows: r.rows, changed: r.affectedRows ?? 0 }; } catch (e) { out = { error: e.message }; }
    await tx.rollback();
  });
  return out;
};
await db.exec(`
  insert into auth.users (id) values ${[A, B, M, V, S].map((x) => `('${x}')`)};
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${V}', null);
  select set_config('request.jwt.claim.sub', '${S}', false);
  select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01'::date, 'Metroidvania', 'fantasy');
  select set_config('request.jwt.claim.sub', '', false);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'units', 'people', 'characters', 'Units', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'units', 'roca');
`);
// Rows for the tables the rules guard. Triggers and links are off while they go in: only the rules are on trial here.
await db.exec(`
  set session_replication_role = replica;
  insert into public.drafts (id, game_id, block_key, kind, title, content, author_id, status, card_id) values
    ('${DRAFT}', 'fw', 'units', 'fact', 'Roca', '{"name":"Roca"}', '${A}', 'open', '${CARD}'),
    ('${HIDDEN}', 'fw', 'units', 'fact', 'Hidden', '{"name":"Hidden"}', '${A}', 'removed', null);
  insert into public.draft_credits (draft_id, profile_id, role) values ('${DRAFT}', '${A}', 'author');
  insert into public.draft_votes (draft_id, voter_id, value) values ('${DRAFT}', '${B}', 1), ('${DRAFT}', '${S}', -1);
  insert into public.draft_shows (draft_id, player_id) values ('${DRAFT}', '${A}'), ('${DRAFT}', '${B}');
  insert into public.chat_messages (game_id, author_id, body, removed_at) values ('fw', '${A}', 'Hello', null), ('fw', '${B}', 'Taken down', now());
  insert into public.chat_reactions (message_id, profile_id, emoji, game_id) select min(id), '${B}', '👍', 'fw' from public.chat_messages;
  insert into public.player_marks (profile_id, game_id, mark) values ('${A}', 'fw', 'one'), ('${B}', 'fw', 'two');
  insert into public.inbox (profile_id, game_id, type) values ('${A}', 'fw', 'test_note'), ('${B}', 'fw', 'test_note'), ('${M}', 'fw', 'test_note');
  insert into public.questions (id, game_id, body, asked_by, status) values ('${QUESTION}', 'fw', 'Where is it?', '${A}', 'open'), (gen_random_uuid(), 'fw', 'Rude one', '${B}', 'removed');
  insert into public.question_askers (question_id, profile_id, game_id) values ('${QUESTION}', '${B}', 'fw');
  insert into public.videos (id, game_id, card_id, youtube_id, added_by, status) values ('${VIDEO}', 'fw', '${CARD}', 'video000001', '${A}', 'live'), (gen_random_uuid(), 'fw', '${CARD}', 'video000002', '${A}', 'removed');
  insert into public.video_votes (video_id, voter_id, value) values ('${VIDEO}', '${B}', 1);
  insert into public.communities (game_id, kind, invite, pitch, listed_by, status) values ('fw', 'discord', 'waiting1', 'Come and play', '${A}', 'waiting'), ('fw', 'discord', 'live1', 'Come and play', '${B}', 'live');
  insert into public.community_votes (community_id, voter_id, value) select id, '${A}', 1 from public.communities where status = 'live';
  insert into public.tier_lists (id, game_id, block_key, profile_id, shared) values ('${LIST}', 'fw', 'units', '${A}', false), ('${SHARED}', 'fw', 'units', '${B}', true);
  insert into public.tier_placements (list_id, card_id, tier_key) values ('${LIST}', '${CARD}', 's'), ('${SHARED}', '${CARD}', 'a');
  insert into public.party_plans (game_id, block_key, profile_id, shared) values ('fw', 'units', '${A}', false), ('fw', 'units', '${B}', true);
  insert into public.tier_list_saves (profile_id) values ('${A}'); insert into public.party_plan_saves (profile_id) values ('${A}');
  insert into public.flags (game_id, draft_id, reason, reporter_id) values ('fw', '${DRAFT}', 'rude', '${B}'), (null, '${HIDDEN}', 'rude', '${S}');
  insert into public.reports (game_id, card_id, kind, reporter_id) values ('fw', '${CARD}', 'confirm', '${A}'), ('fw', '${CARD}', 'not_quite', null);
  insert into public.game_asks (name_key, asker_id, name) values ('chrono', '${A}', 'Chrono'), ('chrono', '${B}', 'Chrono');
  insert into public.staff_messages (author_id, body) values ('${M}', 'Staff only');
  set session_replication_role = origin;
`);

// What everyone can do, table by table ----------------------------------------------------------------------------------
const tables = (await q(`select relname as t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`)).map((r) => r.t);
const readable = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await q(`select string_agg(quote_ident(attname), ', ' order by attnum) as c from pg_attribute
  where attrelid = 'public.${t}'::regclass and attnum > 0 and not attisdropped and has_column_privilege('authenticated', attrelid, attnum, 'select')`))[0].c])));
const writable = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await q(`select quote_ident(attname) as c from pg_attribute
  where attrelid = 'public.${t}'::regclass and attnum > 0 and not attisdropped and attidentity = '' and attgenerated = '' and has_column_privilege('authenticated', attrelid, attnum, 'update') order by attnum limit 1`))[0]?.c])));
// New rows, each one a rule has to judge: their own, someone else's, and a vote on their own work.
const adds = (who) => [
  ...[who, A].map((p) => `insert into public.player_marks (profile_id, game_id, mark) values ('${p}', 'fw', 'new')`),
  ...[who, B].map((p) => `insert into public.draft_votes (draft_id, voter_id, value) values ('${DRAFT}', '${p}', 1) on conflict do nothing`),
  ...[who, B].map((p) => `insert into public.chat_messages (game_id, author_id, body) values ('fw', '${p}', 'New words')`),
  ...[who, A].map((p) => `insert into public.question_askers (question_id, profile_id) values ('${QUESTION}', '${p}')`),
  ...[who, A].map((p) => `insert into public.video_votes (video_id, voter_id, value) values ('${VIDEO}', '${p}', 1)`),
  ...[who, A].map((p) => `insert into public.flags (draft_id, reason, reporter_id) values ('${DRAFT}', 'rude', '${p}')`),
  ...[who, A].map((p) => `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('fw', 'units', 'fact', 'New one', '{"name":"New one"}', '${p}')`),
  `insert into public.draft_votes (draft_id, voter_id, value) values ('${DRAFT}', '${A}', 1)`,
  `insert into public.moderators (profile_id, game_id) values ('${who}', 'fw')`,
  `insert into public.staff_messages (author_id, body) values ('${who}', 'Let me in')`,
  `insert into public.tier_list_saves (profile_id) values ('${who}')`,
  `insert into public.tier_placements (list_id, card_id, tier_key) values ('${LIST}', '${CARD}', 'b')`,
];
const rights = async () => {
  const seen = {};
  for (const [name, who] of Object.entries(people)) {
    for (const t of tables) {
      const r = readable[t] ? await attempt(who, `select ${readable[t]} from public.${t}`) : { error: 'nothing to read' };
      seen[`${name} reads ${t}`] = r.error ?? r.rows.map((x) => JSON.stringify(x, (_, v) => (typeof v === 'bigint' ? String(v) : v))).sort();
      const d = await attempt(who, `delete from public.${t}`);
      seen[`${name} deletes ${t}`] = d.error ?? d.changed;
      if (writable[t]) { const u = await attempt(who, `update public.${t} set ${writable[t]} = ${writable[t]}`); seen[`${name} changes ${t}`] = u.error ?? u.changed; }
    }
    for (const text of adds(who ?? id(0))) { const r = await attempt(who, text); seen[`${name}: ${text}`] = r.error ?? r.changed; }
  }
  return seen;
};
const rules = async () => q(`select tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2`);
const plain = (r) => JSON.stringify(r).replace(/\((?:\\n|\s)*SELECT auth\.uid\(\) AS uid\)/g, 'auth.uid()').replace(/(?:\\n|\s)+/g, ' ');
const differs = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));

const before = await rights(), rulesBefore = await rules();
is(differs(before, await rights()).length === 0, 'trying everything leaves no trace, so before and after can be compared');
is(Array.isArray(before['moderator reads tier_placements']) && before['moderator reads tier_placements'].length === 1 && before['author reads tier_placements'].length === 2
  && before['visitor reads tier_placements'].length === 1, 'the made-up rows tell people apart',
  Object.keys(people).map((n) => [n, before[`${n} reads tier_placements`]?.length]));

// It stops when a row is there twice ------------------------------------------------------------------------------------
const sql = readFileSync(join(dir, mine), 'utf8');
const stops = async (add, clean, m) => {
  await db.exec(add);
  try { await db.exec(sql); is(false, m + ' (it ran)'); } catch (e) { is(/^Nothing was changed/.test(e.message), m, e.message); }
  await db.exec(clean);
  is(JSON.stringify(await rules()) === JSON.stringify(rulesBefore), '...and nothing changed');
};
await stops(`insert into public.moderators (profile_id, game_id) values ('${V}', null)`,
  `delete from public.moderators where ctid = (select max(ctid) from public.moderators where profile_id = '${V}')`, 'it stops when someone is a Village-wide moderator twice');
await stops(`insert into public.tier_list_saves select * from public.tier_list_saves`,
  `delete from public.tier_list_saves where ctid = (select max(ctid) from public.tier_list_saves)`, 'it stops when a save is logged twice');

await run(mine); await run(mine);
const readout = (await q(sql.split('-- 5. Readout')[1].replace(/^[^\n]*\n/, '')))[0], { links_without_one, tables_without_a_key, ...yes } = readout;
is(Object.values(yes).every((v) => v === true) && links_without_one === null && tables_without_a_key === 'chat_thread_marks', 'it runs twice, and its readout is as promised', readout);

// The same rights -------------------------------------------------------------------------------------------------------
const changed = differs(before, await rights());
is(changed.length === 0, `everyone can do exactly what they could (${Object.keys(before).length} things tried)`, changed.slice(0, 8));
const others = (list) => list.filter((r) => r.tablename !== 'tier_placements'), rulesAfter = await rules();
is(plain(others(rulesBefore)) === plain(others(rulesAfter)), `the other ${others(rulesAfter).length} rules say the same, apart from asking once`);
const merged = rulesAfter.filter((r) => r.tablename === 'tier_placements');
is(merged.length === 1 && merged[0].cmd === 'SELECT' && merged[0].roles === '{public}', 'tier_placements has one read rule', merged);

// The keys --------------------------------------------------------------------------------------------------------------
const twice = async (text, m) => { try { await db.exec(text); is(false, m); } catch (e) { is(/duplicate key/.test(e.message), m, e.message); } };
await twice(`insert into public.moderators (profile_id, game_id) values ('${M}', 'fw')`, 'the same moderator still cannot be added twice for a game');
await twice(`insert into public.party_plan_saves select * from public.party_plan_saves`, 'the same save cannot be logged twice');
for (const f of files.filter((f) => f > mine)) await run(f);
