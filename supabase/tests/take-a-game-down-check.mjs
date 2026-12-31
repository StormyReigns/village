// Checks taking a game down and putting it back (20270122000000_take_a_game_down.sql) on an in-memory Postgres: who may, by the
// functions and by every direct write, what's hidden while it's down, that it comes back exactly as it was, and the log.
// Usage: node supabase/tests/take-a-game-down-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270122000000_take_a_game_down.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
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
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, S, G, V, F, X] = [1, 2, 3, 4, 5, 6, 7].map(id);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
const attempt = (who, text) => as(who, text).catch((e) => e.message);
const refused = async (who, text, m, why = /permission denied|row-level security/) => { const r = await attempt(who, text); is(typeof r === 'string' && why.test(r), m, r); };

// S starts a game, G is appointed there, V is an ArchMod, F the Admin (with no moderator row), X started another game. A and B play.
await db.exec(`insert into auth.users (id) values ${[A, B, S, G, V, F, X].map((x) => `('${x}')`)};
  update public.profiles set is_founder = true where id = '${F}'; update public.profiles set created_at = now() - interval '90 days';
  insert into public.moderators (profile_id, game_id) values ('${V}', null);`);
const start = async (who, title, short, date) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '${date}', 'Roguelike', 'fantasy') as id`))[0].id;
const HADES = await start(S, 'Hades', 'Hades', '2020-09-17'), LATER = await start(X, 'Hollow Spire', 'Spire', '2030-02-01'), WAITS = await start(A, 'Free Gems', 'Gems', '2020-02-01');
await as(V, `select public.launch_game('${HADES}')`); await as(V, `select public.launch_game('${LATER}')`); await as(V, `select public.appoint_moderator('${G}', '${HADES}')`);
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${HADES}', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title) values ('${HADES}', 'units', 'people', 'characters', 'Units');`);
const d = (await as(A, `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('${HADES}', 'units', 'fact', 'Zagreus', '{"name":"Zagreus","sections":[],"categories":{}}', '${A}') returning id`))[0].id;
await as(G, `select public.ship_draft('${d}')`);
const say = async (who, game, body) => (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', '${body}') returning id`))[0].id;
const m = await say(A, HADES, 'The pomegranate room'), other = await say(A, LATER, 'A pomegranate elsewhere');
const talk = (await as(A, `insert into public.chat_messages (scope, author_id, body, topic_id) select 'talk', '${A}', 'Village pomegranate', id from public.chat_topics where scope = 'talk' limit 1 returning id`))[0].id;

// Everything about a game, as it stands: its own row and every row anywhere that names it.
const tables = (await q(`select c.table_name t from information_schema.columns c join information_schema.tables x using (table_schema, table_name) where c.table_schema = 'public' and x.table_type = 'BASE TABLE' and c.column_name = 'game_id' and c.table_name <> 'mod_log' order by 1`)).map((r) => r.t);
const whole = async (g) => JSON.stringify([await q(`select (to_jsonb(g) - 'status_before')::text r from public.games g where id = '${g}'`), ...await Promise.all(tables.map((t) => q(`select to_jsonb(x)::text r from public.${t} x where game_id = '${g}' order by 1`)))]);
const status = async (g) => (await q(`select status from public.games where id = '${g}'`))[0].status;
const log = (n = 1) => q(`select actor, action, game_id, subject, reason from public.mod_log order by id desc limit ${n}`);

console.log('Running it');
await as(V, `select public.take_down_game('${WAITS}')`);
const was = [await whole(HADES), await whole(LATER), await whole(WAITS)].join();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is([await whole(HADES), await whole(LATER), await whole(WAITS)].join() === was, 'it changes no game');
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('Who may');
const down = (g, why = `'Not a real game'`) => `select public.take_down_game('${g}', ${why})`, back = (g, why = `'It is fine'`) => `select public.restore_game('${g}', ${why}) as st`;
const NOT = [[null, 'a visitor'], [B, 'a stranger'], [X, "another game's starter"], [S, "the game's starter"], [G, 'its appointed mod']];
const hands = async (who, name, g) => { const had = await whole(g);
  for (const t of [`update public.games set status = 'archived' where id = '${g}'`, `update public.games set status = 'live' where id = '${g}'`, `update public.games set status_before = 'live' where id = '${g}'`, `delete from public.games where id = '${g}'`, `insert into public.games (id, title, status) values ('new-one', 'New', 'live')`,
    `insert into public.mod_log (action, game_id) values ('game_taken_down', '${g}')`, `select public.mod_note('game_restored', '${g}', null)`]) await refused(who, t, `${name}: ${t.slice(0, 48)}...`);
  is(await whole(g) === had, '...and the game is as it was'); };
for (const [who, name] of NOT) {
  await refused(who, down(HADES), `${name} can't take it down`, /Only ArchMods|permission denied/); await refused(who, `select public.take_down_game('${HADES}')`, '...nor the older way', /Only ArchMods|permission denied/);
  await refused(who, back(WAITS), '...nor put one back', /Only ArchMods|permission denied/); await hands(who, name, HADES);
}
for (const [who, name] of [[V, 'an ArchMod'], [F, 'the Admin']]) await hands(who, `${name}, by hand`, HADES);

console.log('Down and back');
const sees = async (who, g = HADES) => (await as(who, `select id from public.games where id = '${g}'`)).length === 1;
const reads = async (who, i = m) => (await as(who, `select id from public.chat_messages where id = ${i}`)).length === 1;
const finds = async (who, fn, here = 'null', only = 'null') => (await as(who, `select id from public.${fn}(p_words => 'pomegranate', p_here => ${here}, p_only => ${only})`)).map((r) => Number(r.id)).sort((a, b) => a - b).join();
const live = async () => (await as(V, `select public.staff_stats() s`))[0].s;
for (const why of ['null', `'  '`, `'no'`, `repeat('x', 301)`]) { await refused(V, down(HADES, why), `it needs a reason: ${why}`, /3 to 300/); }
await refused(V, down('nope'), 'a game that isn\'t there', /isn't here/); await refused(V, back(HADES), 'one that isn\'t down can\'t be put back', /isn't down/);
for (const [who, name, g, st] of [[V, 'an ArchMod', HADES, 'live'], [F, 'the Admin', HADES, 'live'], [V, 'an ArchMod', LATER, 'prelaunch'], [F, 'the Admin', LATER, 'prelaunch']]) {
  const had = await whole(g), lines = (await q('select id from public.mod_log')).length, n = (await live()).games_live;
  is(await status(g) === st, `${name}, a ${st} game`);
  await as(who, down(g)); is(await status(g) === 'archived', '...takes it down');
  is(JSON.stringify(await log()) === JSON.stringify([{ actor: who, action: 'game_taken_down', game_id: g, subject: g === HADES ? 'Hades' : 'Hollow Spire', reason: 'Not a real game' }]), '...with a line in the log, and why', await log());
  is((await live()).games_live === n - 1 && (await live()).games.some((x) => x.id === g && x.status === 'archived'), '...it isn\'t counted as live, and the Staff room still lists it');
  await refused(who, down(g), '...once', /already down/); await refused(who, back(g, `'no'`), '...putting it back needs a reason', /3 to 300/);
  is((await as(who, back(g)))[0].st === st, `...puts it back as ${st}`);
  is(await whole(g) === had && (await q(`select status_before b from public.games where id = '${g}'`))[0].b === null, '...exactly as it was, with everything in it');
  is(JSON.stringify(await log()) === JSON.stringify([{ actor: who, action: 'game_restored', game_id: g, subject: g === HADES ? 'Hades' : 'Hollow Spire', reason: 'It is fine' }]), '...with its own line', await log());
  is((await q('select id from public.mod_log')).length === lines + 2, '...and no others');
}

console.log('While it is down');
const all = [m, other, talk].join();
is(await finds(B, 'search_chats') === all, 'before: search finds all three', await finds(B, 'search_chats'));
await as(V, down(HADES));
for (const [who, name] of [[null, 'a visitor'], [B, 'a stranger'], [X, "another game's starter"], [A, 'who wrote there']]) {
  is(!(await sees(who)) && !(await reads(who)), `${name} sees neither the game nor its chats`); is(await reads(who, other) && await reads(who, talk), '...and every other chat as before');
  for (const [fn, h, o] of [['search_chats', 'null', 'null'], ['search_chats', `'${HADES}'`, 'null'], ['search_chats', 'null', `'${HADES}'`]]) is(!(await finds(who, fn, h, o)).split(',').includes(String(m)), `...nor finds it (${h}, ${o})`); }
for (const [who, name] of [[V, 'an ArchMod'], [S, 'its starter'], [G, 'its appointed mod']]) { is(await sees(who) && await reads(who), `${name} still reads it`); if (who !== V) await refused(who, back(HADES), '...and can\'t put it back', /Only ArchMods/); }
for (const [who, name] of [[null, 'a visitor'], [B, 'a stranger'], [S, 'its starter'], [G, 'its appointed mod'], [V, 'an ArchMod']]) await refused(who, `insert into public.chat_messages (game_id, author_id, body) values ('${HADES}', '${who ?? B}', 'Hello?')`, `${name} can't post there`);
is(await say(B, LATER, 'Hello') > 0, 'posting anywhere else is as before');
await as(V, back(HADES)); is(await reads(null) && await finds(B, 'search_chats') === all && await say(B, HADES, 'Back again') > 0, 'put back: read, found and posted in again');

console.log('Before it launches');
is(await status(WAITS) === 'archived' && (await as(V, back(WAITS)))[0].st === 'draft', 'one taken down before this file waits to launch again');
const m3 = await say(A, WAITS, 'A pomegranate in waiting');
is(!(await finds(B, 'search_chats')).includes(String(m3)) && (await finds(B, 'search_chats', `'${WAITS}'`)).split(',').includes(String(m3)), 'a game being built is found from inside it only, as before');
await as(V, `select public.take_down_game('${WAITS}')`); is(await status(WAITS) === 'archived' && (await log())[0].reason === null, "today's site takes one down with no reason, as before");
await refused(V, `select public.take_down_game('${HADES}')`, '...and never a launched one', /3 to 300/);
await refused(V, `select public.launch_game('${WAITS}')`, 'one that\'s down can\'t be launched', /isn't waiting/);
is(!(await as(B, `insert into public.game_votes (game_id) values ('${WAITS}') returning 1`).catch(() => [])).length, 'nor voted for');
await as(F, back(WAITS)); is((await as(V, `select public.launch_game('${WAITS}') st`))[0].st === 'live' && (await log())[0].action === 'game_launched', 'put back, it launches as ever, with its line in the log', await log());
