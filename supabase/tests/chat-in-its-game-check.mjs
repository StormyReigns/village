// Checks 20270204000000_chat_in_its_game.sql: a message in an entry's or an update's chat is refused from another game, for everyone and straight at the
// table as the browser sends it, and everything else posts as it did. Messages already there stay.
// Usage: node supabase/tests/chat-in-its-game-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
process.on('uncaughtException', (e) => { console.log('  FAIL ' + String(e?.message ?? e).slice(0, 600), e?.where ?? ''); process.exit(1); });
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_chat_in_its_game'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8');
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 800))); process.exitCode = 1; } };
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
`);
const run = async (f) => { try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// The people, two games, and in each an entry and an update -------------------------------------------------------------------
const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const [ADMIN, MOD, STRANGER, STARTER, ARCH] = Array.from({ length: 5 }, (_, i) => id(i + 1));
const CARD = 'aaaaaaaa-2222-4222-8222-222222222222', CARD_B = 'bbbbbbbb-2222-4222-8222-222222222222', DRAFT = 'aaaaaaaa-3333-4333-8333-333333333333', DRAFT_B = 'bbbbbbbb-3333-4333-8333-333333333333', NONE = 'cccccccc-4444-4444-8444-444444444444';
await db.exec(`set session_replication_role = replica; delete from public.chat_messages; delete from public.games;
  ${[ADMIN, MOD, STRANGER, STARTER, ARCH].map((u, i) => `insert into auth.users (id, created_at) values ('${u}', now() - interval '90 days'); delete from public.profiles where id = '${u}'; insert into public.profiles (id, username, display_name, is_founder, created_at) values ('${u}', 'person_${i}', 'Person ${i}', ${u === ADMIN}, now() - interval '90 days');`).join('\n')}
  insert into public.games (id, title, status, preset) values ('aa', 'A', 'live', 'tactics-rpg'), ('bb', 'B', 'live', 'tactics-rpg'), ('own', 'Own', 'draft', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'aa'), ('${STARTER}', 'own'), ('${ARCH}', null);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('aa', 'people', 'Units', 'Units', 0), ('bb', 'people', 'Units', 'Units', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('aa', 'units', 'people', 'characters', 'Units', 0), ('bb', 'units', 'people', 'characters', 'Units', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'aa', 'units', 'ash'), ('${CARD_B}', 'bb', 'units', 'ash');
  insert into public.drafts (id, game_id, block_key, kind, title, content, author_id, status) values ('${DRAFT}', 'aa', 'units', 'fact', 'Up', '{"name":"Up"}', '${STRANGER}', 'open'), ('${DRAFT_B}', 'bb', 'units', 'fact', 'Up', '{"name":"Up"}', '${STRANGER}', 'open');
  set session_replication_role = origin;`);
const q = (v) => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
/** Sends it as this person, straight at the table. Gives null, or what it was refused with. */
async function send(who, game_id, thread_key, more = {}) {
  const r = { game_id, thread_key, author_id: who ?? STRANGER, body: 'Words', ...more };
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false)`);
  try { await db.query(`insert into public.chat_messages (${Object.keys(r).join()}) values (${Object.values(r).map(q).join()})`); return null; } catch (e) { return e.message; }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const all = async () => (await db.query('select id, game_id, thread_key, body, author_id from public.chat_messages order by id')).rows;
const clear = () => db.exec(`update public.chat_messages set created_at = now() - interval '2 days'`);  // so nobody is told to slow down

// Before it: one sent from another game is there, and stays.
is(await send(STRANGER, 'bb', `card:${CARD}`) === null, 'before this one, such a message went in');
const before = await all();
await run(mine); await run(mine);
for (const f of files.filter((f) => f > mine)) await run(f);
const readout = (await db.query(read(mine).split('-- Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
is(Object.values(readout).length === 4 && Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);
is(JSON.stringify(await all()) === JSON.stringify(before), 'messages already there stay as they are');
await db.exec(`update public.chat_messages set body = 'Words, edited' where id = ${before[0].id}`);
is((await all())[0].body === 'Words, edited', '...and can still be changed');

const NO = "That isn't in this game.";
for (const [who, name] of [[STRANGER, 'a stranger'], [MOD, 'a moderator'], [STARTER, 'a new game’s starter'], [ARCH, 'an ArchMod'], [ADMIN, 'the Admin']]) {
  await clear();
  const no = [], yes = [];
  for (const [game, key] of [['bb', `card:${CARD}`], ['aa', `card:${CARD_B}`], ['own', `card:${CARD}`], ['bb', `card:${CARD}~step-1`], ['bb', `card:${CARD.toUpperCase()}`], ['bb', `draft:${DRAFT}`], ['aa', `draft:${DRAFT_B}`]]) no.push([key, await send(who, game, key)]);
  is(no.every(([, why]) => why === NO), `${name} can't send to an entry's or an update's chat from another game`, no);
  await clear();
  for (const [game, key] of [['aa', `card:${CARD}`], ['bb', `card:${CARD_B}`], ['aa', `card:${CARD}~step-1`], ['aa', `draft:${DRAFT}`], ['aa', null]]) yes.push([key, await send(who, game, key)]);
  is(yes.every(([, why]) => why === null), `${name} still can from its own, and in the main chat`, yes);
}
const was = (await all()).length;
const visitor = [await send(null, 'bb', `card:${CARD}`), await send(null, 'aa', `card:${CARD}`)];
is(visitor.every(Boolean) && (await all()).length === was, 'a visitor can send to neither', visitor);

// What it lets through.
await clear();
const through = [];
for (const key of [`card:${NONE}`, `draft:${NONE}`, 'card:nonsense', 'block:units', 'entry:units.ash']) through.push([key, await send(STRANGER, 'bb', key)]);
is(through.every(([, why]) => why === null), 'an entry or update that isn’t there, a Block’s chat and an entry by name go through', through);
is(await send(STRANGER, 'bb', `card:${CARD}`, { kind: 'system' }) !== null, 'nobody gets round it by calling it a note');
await db.exec(`insert into public.chat_messages (game_id, author_id, body, thread_key, kind, event) values ('bb', '${MOD}', 'Note', 'card:${CARD}', 'system', '{"type":"published"}')`);
is((await all()).at(-1).body === 'Note', 'a note the database writes itself is never stopped');

// What it asked before, it still asks.
await clear();
const topic = (await db.query(`select id from public.chat_topics where scope = 'game' and key = 'help' and game_id is null`)).rows[0].id;
is(await send(STRANGER, 'aa', null, { topic_id: topic, body: 'A post' }) === null, 'a post still starts its own thread');
const post = (await all()).at(-1).thread_key;
is([await send(STRANGER, 'aa', post), await send(STRANGER, 'bb', post)].map(String).join('|') === "null|That post isn't here.", 'an answer to it goes in from its game only');
is(await send(STRANGER, 'aa', `card:${CARD}`, { topic_id: topic }) === 'A post starts its own thread.', 'a post can’t be put in an entry’s chat');
is(await send(STRANGER, null, `card:${CARD}`, { scope: 'site' }) === 'Outside a game, a thread is a post.', 'nor can a message outside a game');
await db.close();
