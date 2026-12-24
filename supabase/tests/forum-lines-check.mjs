// Checks 20261225000000_forum_lines.sql (Build 32): a busy comment makes one line ever, a published Draft and a batch make
// one line each naming their builders, milestones, the daily limit with wins first, stale and removed ones dropped, and
// that lines are in nobody's unread count or chats. Same in-memory Postgres and Supabase-like stubs as chat-data-check.mjs;
// players go in the way the browser does, as anon or a signed-in villager.
// Usage: node supabase/tests/forum-lines-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_forum_lines'));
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
for (const f of files.filter((f) => f < mine)) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const [A, B, C, D, E, MOD, S] = [1, 2, 3, 4, 5, 6, 7].map(id);
await db.exec(`
  insert into auth.users (id) values ${[A, B, C, D, E, MOD, S].map((u) => `('${u}')`).join(', ')};
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('big', 'Big Game', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', null);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0), ('big', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'units', 'people', 'characters', 'Units', 0), ('big', 'units', 'people', 'characters', 'Units', 0);
  insert into public.cards (game_id, block_key, slug) select 'big', 'units', 'e-' || i from generate_series(1, 248) i;
  insert into public.card_revisions (card_id, content, summary) select id, jsonb_build_object('name', slug), 'first' from public.cards where game_id = 'big';
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions;
  insert into public.drafts (game_id, block_key, kind, title, content, author_id, status) values ('big', 'units', 'fact', 'Old one', '{"name":"Old one"}', '${A}', 'stable');
`);
const sql = readFileSync(join(process.argv[2], mine), 'utf8');
try { await db.exec(sql); await db.exec(sql); } catch (e) { console.log(`MIGRATION ERROR in ${mine}: ${e.message}`); process.exit(1); }
for (const f of files.filter((f) => f > mine)) await db.exec(readFileSync(join(process.argv[2], f), 'utf8'));
const readout = (await db.query(sql.split('-- 8. Readout')[1].replace(/^[^\n]*\n/, ''))).rows[0];
is(Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

const as = async (uid, q) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return (await db.query(q)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const refused = async (uid, q, m) => { try { const r = await as(uid, q); is(false, m, r); } catch { is(true, m); } };
const lines = async (g = 'fw') => (await db.query(`select id, body, event, kind, thread_key, scope from public.chat_messages where game_id = $1 and thread_key like 'line:%' order by id`, [g])).rows;
const say = async (uid, words, thread = null) => (await as(uid, `insert into public.chat_messages (game_id, author_id, body, thread_key) values ('fw', '${uid}', '${words}', ${thread ? `'${thread}'` : 'null'}) returning id`))[0].id;
const react = (uid, m, e) => as(uid, `insert into public.chat_reactions (message_id, profile_id, emoji) values (${m}, '${uid}', '${e}')`);
const waiting = async () => (await db.query(`select count(*)::int as n from public.forum_lines where posted_at is null and dropped_at is null`)).rows[0].n;
/** As if everything so far happened this long ago. */
const later = (t) => db.exec(`update public.forum_lines set created_at = created_at - interval '${t}', posted_at = posted_at - interval '${t}'`);
const draft = async (uid, name, more = {}) => (await as(uid, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action, card_id, base_revision_id)
  values ('${more.game ?? 'fw'}', 'units', 'fact', '${name}', '${JSON.stringify(more.content ?? { name })}', '${uid}', 'open', '${more.action ?? 'edit'}', ${more.card ? `'${more.card}'` : 'null'}, ${more.base ?? 'null'}) returning id`))[0].id;
const ship = (d) => as(MOD, `select public.ship_draft('${d}')`);

// A busy comment -------------------------------------------------------------------------------------------------------
const m1 = await say(A, 'Hear me out', 'block:units');
await react(B, m1, 'a'); await react(B, m1, 'b'); await react(B, m1, 'c'); await react(C, m1, 'a'); await react(C, m1, 'b');
is((await lines()).length === 0, '5 reactions from 2 people make no line');
await react(A, m1, 'a');
is((await lines()).length === 0, 'its author reacting to it doesn\'t count');
await react(D, m1, 'a');
let got = await lines();
is(got.length === 1 && got[0].event.type === 'busy' && got[0].event.message === m1 && got[0].kind === 'system' && got[0].scope === 'game', 'enough reactions from 3 people make one line', got);
await react(E, m1, 'a');
await as(D, `delete from public.chat_reactions where message_id = ${m1} and profile_id = '${D}'`);
await react(D, m1, 'a');
is((await lines()).length === 1, 'more reactions, or one taken back and given again, make no other');
const m2 = await say(A, 'Exactly five');
for (const [u, e] of [[B, 'a'], [B, 'b'], [C, 'a'], [C, 'b']]) await react(u, m2, e);
is((await lines()).length === 1, '4 reactions make none');
await react(D, m2, 'a');
is((await lines()).length === 2, 'exactly 5 reactions from 3 people make one');
for (const u of [A, B, C, D, E]) await react(u, got[0].id, 'a');
is((await lines()).length === 2, 'a line can be reacted to, and never makes a line itself');

// Nobody's badge or chats ----------------------------------------------------------------------------------------------
await as(A, `select public.follow_chat_thread('game', 'fw', null, true)`);
const m3 = await say(E, 'one real message');
await later('25 hours');
const counts = async () => (await as(A, `select * from public.my_chat_counts()`))[0].total;
const before = await counts();
const d1 = await draft(B, 'Anna');
await db.exec(`insert into public.draft_credits (draft_id, profile_id, role) values ('${d1}', '${B}', 'author'), ('${d1}', '${C}', 'coauthor'), ('${d1}', '${D}', 'spotter')`);
await ship(d1);
got = await lines();
const win = got.at(-1);
is(got.length === 3 && win.event.type === 'win' && win.event.draft === d1 && win.event.isNew === true && win.body === 'Anna went live.', 'a published Draft makes a win', win);
is(JSON.stringify(win.event.builders) === JSON.stringify([B, C, D]), 'naming its builders, the author first', win.event.builders);
is(before === 1 && await counts() === before, 'a line doesn\'t count toward the badge, even following the main chat', [before, await counts()]);
const mineNow = await as(A, `select thread_key, last_id from public.my_chats(50)`);
is(!mineNow.some((r) => r.thread_key?.startsWith('line:')) && Number(mineNow.find((r) => r.thread_key === null).last_id) === Number(m3), 'nor shows in your chats', mineNow);
await refused(A, `select public.follow_chat_thread('game', 'fw', '${win.thread_key}', true)`, 'nobody can follow one');

// What changed ---------------------------------------------------------------------------------------------------------
await later('25 hours');
const anna = (await db.query(`select c.id, p.revision_id from public.cards c join public.card_pointers p on p.card_id = c.id where c.slug = 'anna'`)).rows[0];
await ship(await draft(C, 'Anna', { card: anna.id, base: anna.revision_id, content: { name: 'Anna', order: 4, stats: { 'growths.hp': 50, 'growths.str': 40 } } }));
got = await lines();
is(got.at(-1).event.isNew === false && got.at(-1).event.parts.join() === 'stats:growths.hp,stats:growths.str', 'a fix says which parts it changed, without housekeeping', got.at(-1).event);
await ship(await draft(C, 'Ganon returns', { content: { name: 'Ganon returns', spoiler: true } }));
is((await lines()).at(-1).body === 'A spoiler entry went live.', 'a spoiler entry isn\'t named', (await lines()).at(-1).body);
let n = (await lines()).length;
await as(MOD, `select public.ship_draft('${await draft(B, 'Remove Anna', { action: 'remove', card: anna.id })}')`);
is((await lines()).length === n && await waiting() === 0, 'a removal is no win');
const nope = await draft(B, 'Nope');
await db.exec(`update public.drafts set status = 'declined', decline_reason = 'No source' where id = '${nope}'`);
is((await lines()).length === n && await waiting() === 0, 'nor is a declined Draft');

// A batch --------------------------------------------------------------------------------------------------------------
await later('25 hours');
const rows = (names) => JSON.stringify(names.map((name) => ({ content: { name, sections: [], categories: {} } })));
const batch = async (g, names) => (await as(B, `select public.send_batch('${g}', 'units', 'From a sheet', 'My own sheet', '${rows(names)}'::jsonb) as id`))[0].id;
n = (await lines()).length;
await as(MOD, `select public.ship_batch('${await batch('fw', ['Cai', 'Edric', 'Dawn', 'Felix'])}')`);
got = await lines();
is(got.length === n + 1 && got.at(-1).event.count === 4 && got.at(-1).event.block === 'units' && got.at(-1).event.builders.join() === B, 'a batch makes one line', got.slice(n));
await as(MOD, `select public.ship_batch('${await batch('fw', ['Sarah'])}')`);
is((await lines()).at(-1).event.draft && (await lines()).length === n + 2, 'a batch of one reads like a single Draft');

// The daily limit, wins first -------------------------------------------------------------------------------------------
await ship(await draft(B, 'Third today'));
is((await lines()).length === n + 3, 'three in a day');
const busy = await say(A, 'Waits its turn'), gone = await say(A, 'Rude'), old = await draft(B, 'Fourth');
for (const m of [busy, gone]) for (const [u, e] of [[B, 'a'], [B, 'b'], [C, 'a'], [C, 'b'], [D, 'a']]) { await react(u, m, e); }
await ship(old);
is((await lines()).length === n + 3 && await waiting() === 3, 'a fourth waits', await waiting());
await db.exec(`select public.post_forum_lines()`);
is((await lines()).length === n + 3, 'the timer doesn\'t get round the limit');
await as(MOD, `update public.chat_messages set removed_at = now() where id = ${gone}`);
await later('25 hours');
await db.exec(`select public.post_forum_lines()`);
got = (await lines()).slice(n + 3);
is(got.length === 2 && got[0].event.draft === old && got[1].event.message === busy, 'the next day they show, wins first, without a removed comment', got);
await ship(await draft(B, 'Last place'));
await ship(await draft(B, 'Too late'));
await later('49 hours');
await db.exec(`select public.post_forum_lines()`);
is((await lines()).length === n + 6 && await waiting() === 0, 'one that waited over 2 days is dropped', (await lines()).length - n);

// Milestones -----------------------------------------------------------------------------------------------------------
await as(MOD, `select public.ship_draft('${await draft(B, 'Number 249', { game: 'big' })}')`);
is(!(await lines('big')).some((l) => l.event.type === 'milestone'), 'a number passed before this isn\'t celebrated late');
await as(MOD, `select public.ship_draft('${await draft(B, 'Number 250', { game: 'big' })}')`);
const cheers = async () => (await lines('big')).filter((l) => l.event.type === 'milestone').map((l) => l.event.count);
is((await cheers()).join() === '250', 'passing 250 entries makes one line', await cheers());
const last = (await db.query(`select card_id from public.drafts where title = 'Number 250'`)).rows[0].card_id;
await as(MOD, `select public.ship_draft('${await draft(B, 'Remove it', { game: 'big', action: 'remove', card: last })}')`);
await later('25 hours');
await as(MOD, `select public.ship_draft('${await draft(B, 'Number 250 again', { game: 'big' })}')`);
is((await cheers()).join() === '250', 'dropping under it and passing it again makes no other', await cheers());

// Straight at the tables and functions ----------------------------------------------------------------------------------
for (const [who, name] of [[null, 'a visitor'], [S, 'a stranger'], [MOD, 'a moderator']]) {
  await refused(who, `select * from public.forum_lines`, `${name} can't read the list`);
  await refused(who, `insert into public.forum_lines (game_id, kind, ref, author_id, body, event) values ('fw', 'win', 'x', '${S}', 'Me!', '{}')`, `${name} can't add to it`);
  await refused(who, `delete from public.forum_lines`, `${name} can't clear it`);
  await refused(who, `select public.post_forum_lines()`, `${name} can't post lines`);
  await refused(who, `select public.forum_milestone('fw', '${S}')`, `${name} can't call a milestone`);
}
await refused(S, `insert into public.chat_messages (game_id, author_id, body, kind, event) values ('fw', '${S}', 'I won', 'system', '{"type":"win"}')`, 'a player can\'t write a system line');
await refused(S, `insert into public.chat_messages (game_id, author_id, body, thread_key) values ('fw', '${S}', 'I won', 'line:1')`, 'nor a message that sits among them');
const HG = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
await refused(S, `insert into public.forum_lines (game_id, kind, ref, author_id, body, event) values ('${HG}', 'win', 'x', '${S}', 'Me!', '{}')`, 'a new game\'s starter can\'t add to it for their own game');
await refused(S, `insert into public.chat_messages (game_id, author_id, body, kind, event) values ('${HG}', '${S}', 'I won', 'system', '{"type":"win"}')`, 'nor write a system line there');

// A line that can't be written never fails what caused it.
await db.exec(`alter table public.forum_lines add constraint broken check (game_id <> 'fw') not valid`);
const safe = await draft(B, 'Still ships');
await ship(safe);
is((await db.query(`select status from public.drafts where id = '${safe}'`)).rows[0].status === 'stable', 'a line that fails never stops a publish');
const m9 = await say(A, 'Still fun');
for (const [u, e] of [[B, 'a'], [B, 'b'], [C, 'a'], [C, 'b'], [D, 'a']]) await react(u, m9, e);
is((await db.query(`select count(*)::int as n from public.chat_reactions where message_id = ${m9}`)).rows[0].n === 5, 'nor a reaction');
