// Checks 20261224000000_own_messages.sql (Build 30): authors edit and remove their own chat messages and nobody else's,
// the words before each edit are kept for moderators only, a post others replied to stays, a voted poll's question
// stays, and the table itself is as closed as before. Same in-memory Postgres and Supabase-like stubs as
// chat-data-check.mjs; every check goes in the way the browser does, as anon or a signed-in villager.
// Usage: node supabase/tests/own-messages-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_own_messages'));
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const is = (yes, m) => (yes ? ok(m) : bad(m));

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
  const text = readFileSync(join(process.argv[2], f), 'utf8');
  try { await db.exec(text); if (f === mine) await db.exec(text); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
ok('migrations applied, and this one runs twice');
const readout = (await db.query(readFileSync(join(process.argv[2], mine), 'utf8').split('-- 4. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
const off = Object.entries(readout).filter(([, v]) => v !== true).map(([k]) => k);
is(!off.length, off.length ? 'readout not all true: ' + off.join(', ') : `its readout says true on all ${Object.keys(readout).length} lines`);

// A and B play; M moderates Fortune's Weave; V is a Village moderator; S starts a game of their own.
const id = (n) => `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}`;
const A = id(1), B = id(2), S = id(4), M = id(5), V = id(7);
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${S}'), ('${M}'), ('${V}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${V}', null);
`);
/** Runs as a person (null: signed out), each on its own, as one request would. */
async function as(who, sql) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
    return tx.query(sql);
  });
}
async function refused(who, sql, what, why) {
  try { await as(who, sql); bad(`${what}: allowed`); } catch (e) { is(e.message.includes(why), `${what}: refused (${e.message})`); }
}
async function works(who, sql, what) {
  try { const r = await as(who, sql); ok(what); return r; } catch (e) { bad(`${what}: ${e.message}`); return { rows: [] }; }
}
const row = async (n) => (await db.query(`select * from public.chat_messages where id = ${n}`)).rows[0];
async function say(who, cols) {
  const c = { scope: "'game'", game_id: "'fw'", author_id: `'${who}'`, ...cols };
  return (await as(who, `insert into public.chat_messages (${Object.keys(c).join(', ')}) values (${Object.values(c).join(', ')}) returning id`)).rows[0].id;
}
const edits = async (who, n) => (await as(who, `select body, replaced_by from public.chat_message_edits where message_id = ${n} order by id`)).rows;

// 1. Editing your own ---------------------------------------------------------------------------------------------------
const m1 = await say(A, { body: `'Frist words'`, edited_at: `now() - interval '1 day'` });
is((await row(m1)).edited_at === null, 'a new message is never born edited, whatever the client says');
await works(A, `select public.edit_message(${m1}, '  First words ')`, 'A edits their own message');
let r = await row(m1);
is(r.body === 'First words' && r.edited_at !== null, 'its words changed, tidied, with the time');
is(r.author_id === A && r.game_id === 'fw' && r.kind === 'chat' && r.removed_at === null, 'nothing else about it changed');
await works(A, `select public.edit_message(${m1}, 'First words')`, 'the same words again');
is((await edits(M, m1)).length === 1, '...record nothing');
await refused(B, `select public.edit_message(${m1}, 'Mine now')`, "B edits A's message", 'only edit your own');
await refused(S, `select public.edit_message(${m1}, 'Mine now')`, 'a stranger edits it', 'only edit your own');
await refused(M, `select public.edit_message(${m1}, 'Mine now')`, 'a moderator edits it', 'only edit your own');
await refused(null, `select public.edit_message(${m1}, 'Mine now')`, 'a visitor edits it', 'permission denied');
await refused(A, `select public.edit_message(${m1}, E' \\n ')`, 'edited to nothing', 'needs some words');
await refused(A, `select public.edit_message(${m1}, null)`, 'edited to null', 'needs some words');
await refused(A, `select public.edit_message(${m1}, repeat('a', 4001))`, 'too long', '4000 characters');
await refused(A, `select public.edit_message(999999, 'x')`, 'a message that never was', "isn't here any more");

// 2. The table itself stays closed ----------------------------------------------------------------------------------------
for (const [who, name] of [[A, 'its author'], [B, 'someone else'], [null, 'a visitor']]) {
  await as(who, `update public.chat_messages set body = 'Sneaky', removed_at = now(), edited_at = null where id = ${m1}`).catch(() => {});
  is((await row(m1)).body === 'First words' && (await row(m1)).removed_at === null, `${name} can't update the table directly`);
  await as(who, `delete from public.chat_messages where id = ${m1}`).catch(() => {});
  is(Boolean(await row(m1)), `${name} can't delete it`);
}

// 3. Earlier words: moderators of the place only ----------------------------------------------------------------------------
is(JSON.stringify(await edits(M, m1)) === JSON.stringify([{ body: 'Frist words', replaced_by: A }]), "the game's moderator reads the earlier words");
is((await edits(V, m1)).length === 1, 'so does a Village moderator');
is((await edits(A, m1)).length === 0 && (await edits(B, m1)).length === 0, 'players see none, the author included');
await refused(null, `select * from public.chat_message_edits`, 'a visitor reads them', 'permission denied');
const HG = (await works(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`, 'S starts a game')).rows[0]?.id;
is((await edits(S, m1)).length === 0, "...and reads none of another game's");
for (const who of [A, M, V]) {
  await refused(who, `insert into public.chat_message_edits (message_id, body) values (${m1}, 'x')`, 'writing one directly', 'permission denied');
  await refused(who, `update public.chat_message_edits set body = 'x'`, 'changing one', 'permission denied');
  await refused(who, `delete from public.chat_message_edits`, 'deleting one', 'permission denied');
}
// Since 20261230000000_moderator_limits.sql a moderator can't change anyone's words, or the edited time.
await refused(M, `update public.chat_messages set body = 'Changed by a moderator' where id = ${m1}`, 'a moderator changing the words directly', 'permission denied');
await refused(M, `update public.chat_messages set spoiler = true, edited_at = null where id = ${m1}`, '...or clearing the edited time', 'permission denied');
const stamp = String((await row(m1)).edited_at);
await works(M, `update public.chat_messages set spoiler = true where id = ${m1}`, 'a moderator marks a spoiler');
is(String((await row(m1)).edited_at) === stamp, "...which isn't an edit");

// 4. Removing your own ----------------------------------------------------------------------------------------------------
await refused(B, `select public.remove_message(${m1})`, "B removes A's message", 'only remove your own');
await refused(S, `select public.remove_message(${m1})`, 'a stranger (and a game starter) removes it', 'only remove your own');
await refused(null, `select public.remove_message(${m1})`, 'a visitor removes it', 'permission denied');
await works(A, `select public.remove_message(${m1})`, 'A removes their own');
r = await row(m1);
is(r.removed_at !== null && r.removed_by === A, 'it is hidden, not deleted, and says who did it');
is((await as(A, `select id from public.chat_messages where id = ${m1}`)).rows.length === 0, "players don't see it, its author included");
is((await as(M, `select id from public.chat_messages where id = ${m1}`)).rows.length === 1, 'a moderator still does');
await refused(A, `select public.edit_message(${m1}, 'Back?')`, 'editing it after', "isn't here any more");
await refused(A, `select public.remove_message(${m1})`, 'removing it twice', "isn't here any more");
const m2 = await say(A, { body: `'Rude'` });
await works(M, `update public.chat_messages set removed_at = now(), removed_by = '${M}' where id = ${m2}`, 'a moderator removes a message');
await refused(A, `select public.edit_message(${m2}, 'Nicer')`, '...its author edits it', "isn't here any more");
await refused(A, `select public.remove_message(${m2})`, "...or takes the removal over", "isn't here any more");
is((await row(m2)).removed_by === M, '...so it still says the moderator did it');
await db.exec(`insert into public.chat_messages (game_id, author_id, body, kind) values ('fw', '${A}', 'Ash is now in the app.', 'system')`);
const sys = (await db.query(`select max(id) as n from public.chat_messages`)).rows[0].n;
await refused(A, `select public.edit_message(${sys}, 'x')`, "editing the app's own note", 'only edit your own');
await refused(A, `select public.remove_message(${sys})`, "removing the app's own note", 'only remove your own');

// 5. Forum posts, in and outside a game -------------------------------------------------------------------------------------
for (const [scope, game, topic] of [['game', "'fw'", 'help'], ['site', 'null', 'general'], ['talk', 'null', 'bugs']]) {
  const at = { scope: `'${scope}'`, game_id: game };
  const p = await say(A, { ...at, body: `E'A title\\n\\nWords'`, topic_id: `(select id from public.chat_topics where scope = '${scope}' and key = '${topic}')` });
  await say(A, { ...at, body: `'My own reply'`, thread_key: `'post:${p}'` });
  const theirs = await say(B, { ...at, body: `'A reply'`, thread_key: `'post:${p}'` });
  await works(A, `select public.edit_message(${p}, E'A better title\\n\\nWords')`, `${scope}: the author edits their post`);
  is((await row(p)).thread_key === `post:${p}` && (await row(p)).topic_id !== null, `${scope}: it keeps its thread and topic`);
  await refused(A, `select public.edit_message(${p}, '')`, `${scope}: a post with no title`, 'needs some words');
  await refused(A, `select public.remove_message(${p})`, `${scope}: removing it with someone's reply under it`, 'Others have replied');
  await works(B, `select public.remove_message(${theirs})`, `${scope}: B removes their reply`);
  await works(A, `select public.remove_message(${p})`, `${scope}: then, with only the author's own replies, it can go`);
}

// 6. Pictures and polls -----------------------------------------------------------------------------------------------------
const pic = await say(A, { body: `'Look'`, attachments: `'[{"path":"fw/${A}/aaaaaaaa-1111-4111-8111-111111111111.png","w":1,"h":1}]'` });
await works(A, `select public.edit_message(${pic}, '')`, 'a picture can lose its words');
is((await row(pic)).attachments.length === 1, '...and keeps the picture');
const poll = await say(A, { body: `'Who is best?'`, poll: `jsonb_build_object('options', '[{"label":"Ash"},{"label":"Dawn"}]'::jsonb, 'ends_at', now() + interval '1 day')` });
await works(A, `select public.edit_message(${poll}, 'Who is the best?')`, "a poll's question changes before anyone votes");
await as(B, `insert into public.chat_poll_votes (message_id, profile_id, choice) values (${poll}, '${B}', 1)`);
await refused(A, `select public.edit_message(${poll}, 'Who is the worst?')`, '...not after', 'People have voted');
is((await row(poll)).poll.options.length === 2, 'its choices are as they were');

// 7. Limits -------------------------------------------------------------------------------------------------------------------
const m3 = await say(B, { body: `'One'` });
await db.exec(`delete from public.write_log; insert into public.write_log (who, kind) select '${B}', k from generate_series(1, 60), unnest(array['chat_edit', 'chat_remove']) k`);
await refused(B, `select public.edit_message(${m3}, 'Two')`, 'the 61st edit in an hour', 'Slow down a little: 60 edits');
await refused(B, `select public.remove_message(${m3})`, 'the 61st removal in an hour', 'Slow down a little: 60 removals');
is((await row(m3)).body === 'One' && (await edits(M, m3)).length === 0, '...change and record nothing');
void HG;
