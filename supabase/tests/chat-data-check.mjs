// Checks 20261222000000_chat_data.sql (Build 25): chats outside a game (the site forum, Village talk), topics, follows,
// read marks and mentions. Existing Workshop chats keep their words, threads and authors and post as before; a
// Village-level message posts and reads back; following, reading and the unread counts work; nobody reads or writes
// anyone else's follows, read marks or mentions. Same in-memory Postgres and Supabase-like stubs as asks-check.mjs;
// every check goes in the way the browser does, as anon or a signed-in villager, straight at the tables and functions.
// Usage: node supabase/tests/chat-data-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_chat_data'));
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
// Everything before this migration, then a Workshop chat as it is today, then this migration (twice).
for (const f of files.filter((f) => f !== mine)) {
  if (f > mine) continue;
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}

// A, B and C play; M moderates Fortune's Weave; V is a Village moderator; S will start a game of their own.
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222',
  C = '33333333-3333-3333-3333-333333333333', S = '44444444-4444-4444-4444-444444444444',
  M = '55555555-5555-5555-5555-555555555555', V = '77777777-7777-7777-7777-777777777777';
const CARD = '66666666-6666-6666-6666-666666666666', CARD2 = '88888888-8888-8888-8888-888888888888',
  D1 = '99999999-9999-9999-9999-999999999999';
await db.exec(`
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}'), ('${S}'), ('${M}'), ('${V}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${V}', null);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'heroes', 'people', 'characters', 'Heroes', 0);
  insert into public.cards (id, game_id, block_key, slug) values ('${CARD}', 'fw', 'heroes', 'ash');
  insert into public.drafts (id, game_id, block_key, kind, title, content, author_id, status)
    values ('${D1}', 'fw', 'heroes', 'fact', 'Edric', '{"name":"Edric"}', '${B}', 'open');
  insert into public.chat_messages (game_id, author_id, body) values ('fw', '${A}', 'Hello, everyone');
  insert into public.chat_messages (game_id, author_id, body, thread_key) values ('fw', '${A}', 'How do we set up Heroes?', 'block:heroes');
  insert into public.chat_messages (game_id, author_id, body, thread_key) values ('fw', '${B}', 'Stats first', 'block:heroes');
  insert into public.chat_messages (game_id, author_id, body, thread_key, linked_draft_id) values ('fw', '${B}', 'Edric joins in chapter 2', 'draft:${D1}', '${D1}');
`);
const snapshot = async () => JSON.stringify((await db.query(`select id, game_id, author_id, body, thread_key, linked_draft_id, created_at from public.chat_messages order by id`)).rows);
const before = await snapshot();

const sql = readFileSync(join(process.argv[2], mine), 'utf8');
try { await db.exec(sql); await db.exec(sql); } catch (e) { console.log(`MIGRATION ERROR in ${mine}: ${e.message}`); process.exit(1); }
for (const f of files.filter((f) => f > mine)) await db.exec(readFileSync(join(process.argv[2], f), 'utf8'));
ok('migrations applied, and the chat-data SQL runs twice');
const readout = (await db.query(sql.split('-- 12. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
const off = Object.entries(readout).filter(([, v]) => v !== true).map(([k]) => k);
off.length ? bad('readout not all true: ' + off.join(', ')) : ok(`its readout says true on all ${Object.keys(readout).length} lines`);

const as = async (uid, q) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(q); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, q, label) => { try { const r = await as(uid, q); ok(label); return r; } catch (e) { bad(`${label}: ${e.message}`); return { rows: [] }; } };
const refused = async (uid, q, label, words) => {
  try { await as(uid, q); bad(label + ' (it went through)'); }
  catch (e) { !words || e.message.includes(words) ? ok(label + ' (refused)') : bad(`${label}: refused, but with "${e.message}"`); }
};
const one = async (uid, q) => (await as(uid, q)).rows[0];
const counts = (uid) => one(uid, `select * from public.my_chat_counts()`);
const topic = (scope, key) => `(select id from public.chat_topics where scope = '${scope}' and key = '${key}' and game_id is null)`;
const say = (uid, cols) => `insert into public.chat_messages (${Object.keys(cols).join(', ')}) values (${Object.values(cols).join(', ')}) returning id, scope, thread_key`;
const q = (s) => `'${s.replace(/'/g, "''")}'`;

// 1. Existing Workshop chats: untouched, all 'game', everyone's spot kept with nothing unread ---------------------------
(await snapshot()) === before ? ok('existing messages keep their words, threads, authors and dates') : bad('existing messages changed');
(await one(null, `select count(*) filter (where scope <> 'game') as n from public.chat_messages`)).n == 0 ? ok('...and all of them are game chats') : bad('some existing message is not a game chat');
const backfill = (await db.query(`select profile_id, thread_key, follow, posted from public.chat_thread_marks order by profile_id, thread_key nulls first`)).rows
  .map((r) => `${r.profile_id[0]}:${r.thread_key ?? 'main'}:${r.follow ?? '-'}:${r.posted}`).join(' ');
backfill === `1:main:-:true 1:block:heroes:auto:true 2:block:heroes:-:true 2:draft:${D1}:auto:true`
  ? ok('everyone who posted has a mark; each thread\'s starter follows it') : bad('backfill: ' + backfill);
const b0 = await counts(B);
b0.total === 0 ? ok('nothing reads as unread after the migration') : bad('unread after migration: ' + JSON.stringify(b0));

// 2. The Workshop chat posts and reads as before ------------------------------------------------------------------------
const w = (await works(A, say(A, { game_id: q('fw'), author_id: q(A), body: q('Back again') }), 'a villager posts in the Workshop chat as before')).rows[0];
w?.scope === 'game' && w.thread_key === null ? ok('...it is a game chat, in the main chat') : bad('posted as ' + JSON.stringify(w));
const t1 = (await works(C, say(C, { game_id: q('fw'), author_id: q(C), body: q('Agility too'), thread_key: q('block:heroes') }), 'someone else posts in the Heroes setup thread')).rows[0];
(await one(null, `select count(*) as n from public.chat_messages where game_id = 'fw' and removed_at is null`)).n == 6 ? ok('signed out, the Workshop chat reads every message') : bad('anon read a different count');
await refused(A, say(A, { game_id: q('fw'), author_id: q(B), body: q('As B') }), 'posting as someone else', 'row-level security');
await refused(A, say(A, { game_id: q('fw'), author_id: q(A), body: q('System?'), kind: q('system') }), 'posting a system note', 'row-level security');
(await counts(A)).threads === 1 ? ok('A started the Heroes thread, so C\'s reply is 1 unread for A') : bad('A counts: ' + JSON.stringify(await counts(A)));
(await counts(B)).threads === 0 ? ok('B posted there but never followed it: nothing in the badge') : bad('B counts: ' + JSON.stringify(await counts(B)));

// 3. Village-level chats: the site forum and Village talk ---------------------------------------------------------------
const s1 = (await works(A, say(A, { scope: q('site'), author_id: q(A), body: q('Hello, village') }), 'a villager posts in the site chat (no game)')).rows[0];
s1?.scope === 'site' ? ok('...stored as a site message') : bad('site post as ' + JSON.stringify(s1));
(await one(null, `select body from public.chat_messages where scope = 'site' and id = ${s1?.id ?? 0}`))?.body === 'Hello, village'
  ? ok('signed out, it reads back') : bad('site message not readable');
const post = (await works(A, say(A, { scope: q('site'), author_id: q(A), body: q('Idea: a dark mode'), topic_id: topic('site', 'ideas') }), 'a villager starts a site forum post in Ideas')).rows[0];
post?.thread_key === `post:${post?.id}` ? ok('...the database names its thread after it') : bad('post as ' + JSON.stringify(post));
const PK = post?.thread_key;
const r1 = (await works(B, say(B, { scope: q('site'), author_id: q(B), body: q('Yes please'), thread_key: q(PK), reply_to: post?.id ?? 0 }), 'another villager replies to the post')).rows[0];
const talk = (await works(C, say(C, { scope: q('talk'), author_id: q(C), body: q('The tier list Block needs ties'), topic_id: topic('talk', 'blocks') }), 'a Village talk post in Blocks')).rows[0];
talk?.scope === 'talk' ? ok('...stored as Village talk') : bad('talk post as ' + JSON.stringify(talk));
const gp = (await works(B, say(B, { game_id: q('fw'), author_id: q(B), body: q('Where is the third key?'), topic_id: topic('game', 'help') }), 'a game forum post in Help')).rows[0];
gp?.thread_key === `post:${gp?.id}` ? ok('...a game post gets its own thread too') : bad('game post as ' + JSON.stringify(gp));
await refused(A, say(A, { scope: q('site'), game_id: q('fw'), author_id: q(A), body: q('Mixed') }), 'a site message that names a game', 'chat_messages_scope_check');
await refused(A, say(A, { scope: q('game'), author_id: q(A), body: q('No game') }), 'a game message with no game', 'nobody posts in a game taken down');
// The table's own rule stands behind that one, for writes the policies don't see.
try { await db.query(say(A, { scope: q('game'), author_id: q(A), body: q('No game') })); bad('a game message with no game got past the table'); }
catch (e) { e.message.includes('chat_messages_scope_check') ? ok('...nor by the table itself (refused)') : bad(`a game message with no game, past the policies: ${e.message}`); }
await refused(A, say(A, { scope: q('elsewhere'), author_id: q(A), body: q('Where') }), 'a place that does not exist', 'chat_messages_scope_check');
await refused(A, say(A, { scope: q('site'), author_id: q(A), body: q('Thread'), thread_key: q(`card:${CARD}`) }), 'an entry thread outside a game', 'Outside a game, a thread is a post.');
await refused(A, say(A, { scope: q('site'), author_id: q(A), body: q('Topic'), topic_id: topic('game', 'help') }), "a game's topic on a site post", "That topic isn't one of this place's.");
await refused(A, say(A, { scope: q('talk'), author_id: q(A), body: q('Topic'), topic_id: topic('site', 'ideas') }), "the site's topic in Village talk", "That topic isn't one of this place's.");
await refused(A, say(A, { scope: q('site'), author_id: q(A), body: q('Two'), topic_id: topic('site', 'ideas'), thread_key: q(PK) }), 'a post that also names a thread', 'A post starts its own thread.');
await refused(A, say(A, { scope: q('site'), author_id: q(A), body: q('Lost'), thread_key: q('post:999999') }), 'a reply to a post that is not there', "That post isn't here.");
await refused(A, say(A, { scope: q('talk'), author_id: q(A), body: q('Wrong place'), thread_key: q(PK) }), 'a reply to a site post from Village talk', "That post isn't here.");
const starter = await one(A, `select follow, posted, last_read_id from public.chat_thread_marks where thread_key = '${PK}'`);
starter?.follow === 'auto' ? ok('the post\'s author follows it by themselves') : bad('starter mark: ' + JSON.stringify(starter));
const replier = await one(B, `select follow, posted, last_read_id from public.chat_thread_marks where thread_key = '${PK}'`);
replier?.follow === null && replier.posted && Number(replier.last_read_id) === Number(r1?.id) ? ok('a replier isn\'t made to follow it, but their read mark is at their reply') : bad('replier mark: ' + JSON.stringify(replier));

// 4. Messages stay where they were posted ---------------------------------------------------------------------------
await refused(M, `update public.chat_messages set scope = 'site', game_id = null where id = ${w?.id ?? 0}`, "a moderator moves a message to the site", 'permission denied');
await refused(M, `update public.chat_messages set thread_key = 'block:heroes' where id = ${w?.id ?? 0}`, 'a moderator moves a message into a thread', 'permission denied');
await refused(M, `update public.chat_messages set author_id = '${M}' where id = ${w?.id ?? 0}`, 'a moderator changes who wrote it', 'permission denied');
await works(M, `update public.chat_messages set spoiler = true where id = ${w?.id ?? 0}`, 'a moderator still marks a spoiler');
const moved = await as(A, `update public.chat_messages set spoiler = false where id = ${w?.id ?? 0} returning id`);
moved.rows.length === 0 ? ok("a player can't change a message at all (no update)") : bad('A changed a message');

// 5. Follow, read, unread -----------------------------------------------------------------------------------------------
await works(C, `select public.follow_chat_thread('site', null, '${PK}', true)`, 'C follows the dark-mode post');
const cMark = await one(C, `select follow, last_read_id from public.chat_thread_marks where thread_key = '${PK}'`);
cMark?.follow === 'self' && Number(cMark.last_read_id) === Number(r1?.id) ? ok('...followed by choice, starting with nothing unread') : bad('C mark: ' + JSON.stringify(cMark));
const r2 = (await works(B, say(B, { scope: q('site'), author_id: q(B), body: q('With a moon icon'), thread_key: q(PK) }), 'B adds to the post')).rows[0];
const c1 = await counts(C);
c1.threads === 1 && c1.total === 1 ? ok('C has 1 unread in what they follow') : bad('C counts: ' + JSON.stringify(c1));
const cList = (await as(C, `select * from public.my_chats(10)`)).rows;
const cRow = cList.find((r) => r.thread_key === PK);
cRow?.unread === 1 && Number(cRow.last_id) === Number(r2?.id) && cRow.scope === 'site' && cRow.game_id === null
  ? ok("C's chats list the post with 1 unread and its newest message") : bad('my_chats: ' + JSON.stringify(cList));
await works(C, `select public.mark_chat_read('site', null, '${PK}', ${r2?.id ?? 0})`, 'C reads it');
(await counts(C)).total === 0 ? ok('...and nothing is unread') : bad('after reading: ' + JSON.stringify(await counts(C)));
await works(C, `select public.mark_chat_read('site', null, '${PK}', ${post?.id ?? 0})`, 'an older read mark arrives late');
Number((await one(C, `select last_read_id from public.chat_thread_marks where thread_key = '${PK}'`)).last_read_id) === Number(r2?.id)
  ? ok('...the mark never moves back (the exact spot to return to is kept)') : bad('mark moved back');
await works(C, `select public.mark_chat_read('site', null, '${PK}', 99999999)`, 'a read mark past the newest message');
Number((await one(C, `select last_read_id from public.chat_thread_marks where thread_key = '${PK}'`)).last_read_id) === Number(r2?.id)
  ? ok('...stops at the newest message') : bad('mark ran past the newest message');
await works(C, `select public.follow_chat_thread('site', null, '${PK}', false)`, 'C unfollows');
await works(B, say(B, { scope: q('site'), author_id: q(B), body: q('And stars'), thread_key: q(PK) }), 'B adds more');
(await counts(C)).total === 0 ? ok('an unfollowed thread stays out of the badge') : bad('after unfollowing: ' + JSON.stringify(await counts(C)));
!(await as(C, `select * from public.my_chats(10)`)).rows.some((r) => r.thread_key === PK) ? ok("...and out of C's chats") : bad('unfollowed thread still listed');
await works(C, `select public.follow_chat_thread('game', 'fw', 'card:${CARD}', true)`, "C follows Ash's thread before anyone talks there");
await works(C, `select public.mark_chat_read('game', 'fw', null, 1)`, "C reads Fortune's Weave's main chat");
await refused(C, `select public.follow_chat_thread('site', null, 'post:999999', true)`, 'following a post that is not there', "That chat isn't here.");
await refused(C, `select public.follow_chat_thread('site', null, 'card:${CARD}', true)`, 'following an entry thread outside its game', "That chat isn't here.");
await refused(C, `select public.follow_chat_thread('game', 'nope', 'card:${CARD}', true)`, 'following in a game that is not there', "That chat isn't here.");
await refused(C, `select public.follow_chat_thread('game', 'fw', 'block:nothing', true)`, 'following a Block that is not there', "That chat isn't here.");
await refused(C, `select public.follow_chat_thread('game', 'fw', 'card:${CARD}', null)`, 'following without saying on or off', 'Say whether to follow it.');
await refused(C, `select public.mark_chat_read('game', 'fw', 'card:${CARD}', null)`, 'reading without saying how far', 'Say which message was read.');
await refused(null, `select public.follow_chat_thread('site', null, '${PK}', true)`, 'signed out, nobody follows', 'permission denied');
await refused(null, `select public.mark_chat_read('site', null, '${PK}', 1)`, 'signed out, nobody marks read', 'permission denied');
await refused(null, `select * from public.my_chat_counts()`, 'signed out, there is no badge', 'permission denied');

// 6. Mentions and replies -------------------------------------------------------------------------------------------
const tag = (await works(A, say(A, { game_id: q('fw'), author_id: q(A), body: q(`Ask <@${B}> and <@${B}> and me <@${A}>`) }), 'A mentions B (twice) and themself')).rows[0];
const bTags = (await as(B, `select why, message_id from public.chat_mentions where read_at is null`)).rows;
bTags.some((r) => r.why === 'tag' && Number(r.message_id) === Number(tag?.id)) && bTags.filter((r) => r.why === 'tag').length === 1
  ? ok('B is tagged once') : bad('B mentions: ' + JSON.stringify(bTags));
!(await as(A, `select 1 from public.chat_mentions where message_id = ${tag?.id ?? 0}`)).rows.length ? ok('mentioning yourself is not news') : bad('A was told of their own mention');
const aReplies = (await as(A, `select why from public.chat_mentions where message_id = ${r1?.id ?? 0}`)).rows;
aReplies[0]?.why === 'reply' ? ok("B's reply to A's post is news for A") : bad('A replies: ' + JSON.stringify(aReplies));
const bBadge = await counts(B);
bBadge.mentions === 1 ? ok("B's badge counts the mention") : bad('B badge: ' + JSON.stringify(bBadge));
await works(B, `select public.mark_chat_read('game', 'fw', null, ${tag?.id ?? 0})`, "B reads the main chat up to the mention");
(await counts(B)).mentions === 0 ? ok('...which reads the mention too') : bad('after reading: ' + JSON.stringify(await counts(B)));
const cleared = (await one(A, `select public.mark_chat_mentions_read() as n`)).n;
cleared >= 1 && (await counts(A)).mentions === 0 ? ok('"mark all read" clears A\'s mentions') : bad('mark all read: ' + cleared);

// 7. A new entry's thread moves to its card when published ------------------------------------------------------------
await db.exec(`insert into public.cards (id, game_id, block_key, slug) values ('${CARD2}', 'fw', 'heroes', 'edric');
  update public.drafts set card_id = '${CARD2}' where id = '${D1}';`);
const bEdric = (await db.query(`select thread_key, follow from public.chat_thread_marks where profile_id = '${B}' and thread_key in ('draft:${D1}', 'card:${CARD2}')`)).rows;
bEdric.length === 1 && bEdric[0].thread_key === `card:${CARD2}` && bEdric[0].follow === 'auto'
  ? ok("publishing Edric moves B's follow from the Draft's thread to the card's") : bad('B Edric marks: ' + JSON.stringify(bEdric));
await works(C, say(C, { game_id: q('fw'), author_id: q(C), body: q('He has a bow'), thread_key: q(`card:${CARD2}`) }), "C posts in Edric's card thread");
await works(A, say(A, { game_id: q('fw'), author_id: q(A), body: q('An old tab still says draft'), thread_key: q(`draft:${D1}`) }), 'A posts from an old tab, under the Draft key');
(await counts(B)).threads === 2 ? ok("both count as Edric's thread: 2 unread for B") : bad('B after publish: ' + JSON.stringify(await counts(B)));
const aOld = await one(A, `select thread_key from public.chat_thread_marks where thread_key = 'card:${CARD2}'`);
aOld?.thread_key === `card:${CARD2}` ? ok("A's read mark lands on the card's thread, not the Draft's") : bad('A mark: ' + JSON.stringify(aOld));
const hide = (await db.query(`select id from public.chat_messages where author_id = '${A}' and thread_key = 'draft:${D1}' order by id desc limit 1`)).rows[0].id;
await works(M, `update public.chat_messages set removed_at = now(), removed_by = '${M}' where id = ${hide}`, 'a moderator removes the old-tab message');
(await counts(B)).threads === 1 ? ok('a removed message no longer counts') : bad('after removal: ' + JSON.stringify(await counts(B)));

// 8. Only your own: follows, read marks and mentions -----------------------------------------------------------------
const bSees = (await as(B, `select distinct profile_id from public.chat_thread_marks`)).rows;
bSees.length === 1 && bSees[0].profile_id === B ? ok("a villager reads only their own follows and read marks") : bad('B read ' + JSON.stringify(bSees));
const bMentions = (await as(B, `select distinct profile_id from public.chat_mentions`)).rows;
bMentions.every((r) => r.profile_id === B) ? ok('...and only their own mentions') : bad('B read mentions ' + JSON.stringify(bMentions));
// The ones with a tag in them and no mark of yours came later (20270130000000_forum_list.sql, checked in forum-list-check.mjs).
(await as(B, `select * from public.my_chats(50)`)).rows.filter((r) => r.follow || r.posted).length === (await db.query(`select count(*) as n from public.chat_thread_marks where profile_id = '${B}' and (follow in ('self','auto') or (posted and follow is distinct from 'off'))`)).rows[0].n * 1
  ? ok('my_chats lists only your own') : bad('my_chats size differs');
await refused(null, `select * from public.chat_thread_marks`, 'signed out, marks are closed', 'permission denied');
await refused(null, `select * from public.chat_mentions`, 'signed out, mentions are closed', 'permission denied');
await refused(C, `insert into public.chat_thread_marks (profile_id, scope, game_id, thread_key, follow) values ('${C}', 'site', null, '${PK}', 'self')`, 'a villager writes a mark straight into the table', 'permission denied');
await refused(C, `insert into public.chat_thread_marks (profile_id, scope, game_id, thread_key, follow) values ('${A}', 'site', null, '${PK}', 'off')`, "...or someone else's", 'permission denied');
await refused(C, `update public.chat_thread_marks set last_read_id = 0`, 'a villager rewinds marks straight in the table', 'permission denied');
await refused(C, `delete from public.chat_thread_marks`, 'a villager deletes marks', 'permission denied');
await refused(C, `insert into public.chat_mentions (message_id, profile_id, why, scope) values (${w?.id ?? 0}, '${A}', 'tag', 'game')`, 'a villager makes up a mention', 'permission denied');
await refused(C, `update public.chat_mentions set read_at = null`, "a villager un-reads mentions in the table", 'permission denied');
await refused(C, `select public.chat_thread_exists('game', 'fw', 'card:${CARD}')`, 'the thread check is internal', 'permission denied');

// 9. Topics: everyone reads, moderators add (a game's for their game, Village moderators for the rest) -----------------
const names = (await as(null, `select scope, key from public.chat_topics order by scope, position`)).rows.map((r) => `${r.scope}:${r.key}`).join(' ');
names === 'game:help game:story game:builds site:general site:ideas talk:blocks talk:ideas talk:bugs' ? ok('signed out, the starting topics read: ' + names) : bad('topics: ' + names);
await db.exec(`insert into public.profiles (id, username, display_name) values ('${S}', 'starter', 'Starter') on conflict (id) do nothing`);
const started = await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`).catch((e) => { bad('start_game: ' + e.message); return { rows: [] }; });
const HG = started.rows[0]?.id;
HG ? ok(`S starts a game of their own (${HG})`) : bad('S could not start a game');
await works(S, `select public.add_chat_topic('game', '${HG}', 'speedruns', 'Speedruns')`, "the new game's starter adds a topic to their own game");
await refused(S, `select public.add_chat_topic('game', 'fw', 'lore', 'Lore')`, "...but not to someone else's game", 'Only moderators add topics');
await refused(S, `select public.add_chat_topic('site', null, 'memes', 'Memes')`, '...nor to the site forum', 'Only moderators add topics');
await refused(S, `select public.add_chat_topic('game', null, 'memes', 'Memes')`, '...nor to every game', 'Only moderators add topics');
await refused(S, `insert into public.chat_topics (scope, key, name) values ('site', 'memes', 'Memes')`, 'the starter writes a topic straight into the table', 'permission denied');
(await as(S, `select * from public.chat_thread_marks where profile_id = '${A}'`)).rows.length === 0 ? ok("the starter sees none of A's marks") : bad("S read A's marks");
await refused(A, `select public.add_chat_topic('site', null, 'memes', 'Memes')`, 'a villager adds a site topic', 'Only moderators add topics');
await works(V, `select public.add_chat_topic('site', null, 'showcase', 'Show and tell')`, 'a Village moderator adds a site topic');
await refused(V, `select public.add_chat_topic('site', null, 'Showcase', 'Again')`, '...but not the same one twice', 'That topic is already here.');
await refused(M, `select public.add_chat_topic('game', 'fw', 'help', 'Help')`, "a game's moderator repeats a topic every game has", 'That topic is already here.');
await refused(V, `select public.add_chat_topic('game', 'fw', 'Bad Key!', 'Bad')`, 'a topic key with spaces', 'chat_topics_key');
await works(S, say(S, { game_id: q(HG ?? 'x'), author_id: q(S), body: q('Fastest Asphodel?'), topic_id: `(select id from public.chat_topics where key = 'speedruns')` }), "a post in the new game's own topic");
await refused(A, say(A, { game_id: q('fw'), author_id: q(A), body: q('Wrong game'), topic_id: `(select id from public.chat_topics where key = 'speedruns')` }), "...that topic isn't Fortune's Weave's", "That topic isn't one of this place's.");

// 10. Limits ---------------------------------------------------------------------------------------------------------
await db.exec(`delete from public.write_log; insert into public.write_log (who, kind) select '${C}', 'chat_follow' from generate_series(1, 200);`);
await refused(C, `select public.follow_chat_thread('site', null, '${PK}', true)`, 'the 201st follow in an hour', 'Slow down a little: 200 follows an hour at most.');
await db.exec(`insert into public.write_log (who, kind) select '${C}', 'chat_read' from generate_series(1, 2000);`);
await works(C, `select public.mark_chat_read('site', null, '${PK}', 1)`, 'at the read limit, a mark that would not move costs nothing');
const newest = (await db.query(`select max(id) as n from public.chat_messages where thread_key = 'card:${CARD2}'`)).rows[0].n;
await works(B, `select public.mark_chat_read('game', 'fw', 'card:${CARD2}', ${newest})`, 'someone under the limit still reads');
await db.exec(`insert into public.write_log (who, kind) select '${B}', 'chat_read' from generate_series(1, 2000);`);
await works(A, say(A, { game_id: q('fw'), author_id: q(A), body: q('One more'), thread_key: q(`card:${CARD2}`) }), 'A posts in Edric\'s thread again');
await refused(B, `select public.mark_chat_read('game', 'fw', 'card:${CARD2}', ${newest} + 1000)`, 'the 2001st read mark in an hour', 'Slow down a little.');
await db.exec(`insert into public.write_log (who, kind) select '${V}', 'chat_topic' from generate_series(1, 20);`);
await refused(V, `select public.add_chat_topic('talk', null, 'art', 'Art')`, 'the 21st topic in a day', 'Slow down a little: 20 topics a day at most.');
