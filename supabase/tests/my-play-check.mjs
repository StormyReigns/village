// Checks My play's links and the marks' cap (20270118000000_my_play_links.sql) on an in-memory Postgres with the same Supabase-like
// stubs as made-by-check.mjs: only the owner reads and changes links, one pair is one row, only what a Planner uses can be put together,
// every write has a cap, and a visitor, a stranger and a new game's starter get nowhere by writing the tables directly.
// Usage: node supabase/tests/my-play-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const read = (part) => readFileSync(join(process.argv[2], files.find((f) => f.includes(part))), 'utf8');
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const check = (yes, m, more = '') => (yes ? ok(m) : bad(`${m} ${more}`));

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

// Running it -----------------------------------------------------------------------------------------------------------
const mine = read('my_play_links');
const good = (r) => { const { players_over_the_cap: over, ...yes } = r; return Number(over) === 0 && Object.keys(yes).length === 7 && Object.values(yes).every((v) => v === true); };
let readout = (await db.exec(mine.replace(/\r?\n/g, '\r\n'))).at(-1).rows[0];
check(good(readout), 'it runs twice, and its readout is as promised', JSON.stringify(readout));
await db.exec(read('_my_map'));
// Only is_seed from the seed file: the rest of it has moved on since.
await db.exec(read('seed_content').match(/create or replace function public\.is_seed[\s\S]*?\$\$;/)[0]);
readout = (await db.exec(mine)).at(-1).rows[0];
check(good(readout), 'after the older ones run again, it puts its part back', JSON.stringify(readout));

// People, games, entries ----------------------------------------------------------------------------------------------
const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555', Q = '66666666-6666-6666-6666-666666666666';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}'), ('${Q}');`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const j = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const start = async (who, title, short) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
const gid = await start(S, 'Hollow Spire', 'Spire'), other = await start(X, 'Other Tower', 'Tower');
const id = (n) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CARDS = { ANNA: id(1), LOOSE: id(8) };
const [ANNA, LEDA, SWORD, BOW, KNIGHT, HUT, FAR, LOOSE] = ['units.anna', 'units.leda', 'gear.sword', 'gear.bow', 'jobs.knight', 'homes.hut', 'gear.axe', 'gear.unseen'];
let made = 0;
const entry = async (key, g, name) => {
  const card = id(++made), [block, slug] = key.split('.');
  await db.exec(`insert into public.cards (id, game_id, block_key, slug, position) values ('${card}', '${g}', '${block}', '${slug}', 0)`);
  if (name) await db.exec(`with r as (insert into public.card_revisions (card_id, content) values ('${card}', ${j({ name, sections: [], categories: {} })}) returning id)
    insert into public.card_pointers (card_id, channel, revision_id) select '${card}', 'stable', id from r`);
};
for (const g of [gid, other]) {
  await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${g}', 'all', 'All', 'All', 50);
    insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${g}', 'units', 'all', 'characters', 'Units', 0), ('${g}', 'gear', 'all', 'items', 'Gear', 1),
      ('${g}', 'jobs', 'all', 'classes', 'Jobs', 2), ('${g}', 'homes', 'all', 'items', 'Homes', 3);
    insert into public.game_blocks (game_id, block_key, page_key, type, title, position, plan_setup) values ('${g}', 'party', 'all', 'planner', 'Party', 4,
      ${j({ roster: 'units', classes: 'jobs', slots: [{ key: 'w', label: 'Weapon', from: 'gear', count: 1 }] })})`);
}
for (const [key, name] of [[ANNA, 'Anna'], [LEDA, 'Leda'], [SWORD, 'Sword'], [BOW, 'Bow'], [KNIGHT, 'Knight'], [HUT, 'Hut']]) await entry(key, gid, name);
await entry(FAR, other, 'Axe'); await entry(LOOSE, gid, null);

const rows = async () => JSON.stringify((await db.query('select profile_id, game_id, a, b, run from public.player_links order by 1, 2, 3, 4, 5')).rows);
const marks = async () => JSON.stringify((await db.query('select profile_id, game_id, mark from public.player_marks order by 1, 2, 3')).rows);
/** Refused, or no row reached; either way nothing changed. */
const stopped = async (uid, sql, label, word) => {
  const was = (await rows()) + (await marks()); let why = 'no row was theirs';
  try { const r = await as(uid, sql); if (r.affectedRows || r.rows.length) why = ''; } catch (e) { why = e.message; }
  check(why && (!word || word.test(why)) && (await rows()) + (await marks()) === was, `${label} (stopped)`, `"${why}"`);
};
const l = (a, b, run) => ({ a, b, ...(run === undefined ? {} : { run }) });
const save = (adds, drops = [], g = gid) => `select public.save_links('${g}', ${j(adds)}, ${j(drops)}) as l`;
const put = async (who, adds, drops, g) => (await as(who, save(adds, drops, g))).rows[0].l;
const play = async (who, g = gid) => (await as(who, `select public.my_play('${g}') as p`)).rows[0].p;

// Putting two together ------------------------------------------------------------------------------------------------
let now = await put(P, [l(SWORD, ANNA, 'theodora')]);
check(now.length === 1 && now[0].a === ANNA && now[0].b === SWORD && now[0].an === 'Anna' && now[0].bn === 'Sword' && now[0].run === 'theodora',
  'a sword with Anna, answered with both names', JSON.stringify(now));
now = await put(P, [l(ANNA, SWORD, 'theodora'), l(SWORD, ANNA, 'theodora')]);
check(now.length === 1, 'Anna with the sword is the same one thing, however it is sent');
now = await put(P, [l(ANNA, KNIGHT), l(SWORD, KNIGHT)]);
check(now.length === 3 && now.filter((x) => x.run === '').length === 2, 'a class with a unit and with an item, for every run', JSON.stringify(now));
now = await put(P, [l(ANNA, HUT), l(ANNA, LEDA), l(ANNA, FAR), l(ANNA, 'gear.nothing'), l(LEDA, 'units.sword'), l(ANNA, ANNA), l(ANNA, BOW)]);
check(now.length === 4 && now.some((x) => x.b === BOW), "a Block no Planner uses, the same Block, another game's entry, one that isn't there, one under the wrong Block and itself are left out; the good one is kept", JSON.stringify(now));
now = await put(P, [l(ANNA, LOOSE)]);
check(now.length === 4 && (await rows()).includes(CARDS.LOOSE), "an entry that isn't in the app is kept but not listed");
now = await put(P, [], [l(LOOSE, ANNA), l(BOW, ANNA), l(LEDA, BOW)]);
check(now.length === 3 && !(await rows()).includes(CARDS.LOOSE), 'taking apart works in either order, and one that is not there is no trouble');
await db.exec(`update public.game_blocks set page_key = null where game_id = '${gid}' and block_key = 'party'`);
check((await put(P, [l(LEDA, BOW)])).length === 3, 'with the Planner out of the app nothing new goes together');
check((await put(P, [], [l(SWORD, KNIGHT)])).length === 2, '...and what is there can still be taken apart');
await db.exec(`update public.game_blocks set page_key = 'all' where game_id = '${gid}' and block_key = 'party'`);

// What isn't a link ---------------------------------------------------------------------------------------------------
for (const [v, what] of [[[{ a: 'x', b: ANNA }], 'a name that is not one'], [[{ a: ANNA }], 'half a pair'], [['x'], 'words'], [[[ANNA, SWORD]], 'a list in a list'], [[l(ANNA, SWORD, 'a run!')], 'a run that is not one'],
  [{ a: ANNA, b: SWORD }, 'not a list'], [[l(ANNA, SWORD, { x: 1 })], 'a run that is an object']]) await stopped(P, save(v), what, /aren't links/);
await stopped(P, save(Array(201).fill(l(ANNA, BOW))), '201 at once', /200 at most/);
await stopped(P, save([l(ANNA, BOW)], [], 'no-such-game'), "a game that isn't here", /isn't here/);
check((await as(P, `select public.save_links('${gid}', null, null) as l`)).rows[0].l.length === 2, 'nothing to save changes nothing');

// Whose they are ------------------------------------------------------------------------------------------------------
const people = [[null, 'a visitor'], [Q, 'a stranger'], [S, "the game's own starter"], [X, "another new game's starter"]];
await stopped(null, save([l(ANNA, BOW)]), 'a visitor saves through the function', /permission denied/);
await stopped(null, `select public.my_play('${gid}')`, 'a visitor asks for theirs', /permission denied/);
await stopped(null, `select public.my_links('${gid}')`, 'a visitor asks for the links alone', /permission denied/);
for (const [who, name] of people) {
  await stopped(who, 'select * from public.player_links', `${name} reads the table`);
  await stopped(who, `insert into public.player_links (profile_id, game_id, a, b) values ('${who ?? P}', '${gid}', '${id(2)}', '${id(4)}')`, `${name} adds a row of their own by hand`, /permission denied/);
  await stopped(who, `insert into public.player_links (profile_id, game_id, a, b) values ('${P}', '${gid}', '${id(2)}', '${id(4)}')`, `${name} adds one to someone else`, /permission denied/);
  await stopped(who, `update public.player_links set run = 'mine'`, `${name} changes them`, /permission denied/);
  await stopped(who, `delete from public.player_links`, `${name} deletes them`, /permission denied/);
}
await stopped(P, `delete from public.player_links`, 'the owner deletes by hand', /permission denied/);
check((await play(Q)).links.length === 0 && (await put(Q, [], [l(ANNA, SWORD, 'theodora')])).length === 0 && (await play(P)).links.length === 2, "a stranger's save touches only their own");

// Marks ---------------------------------------------------------------------------------------------------------------
const mark = (who, list, g = gid) => `insert into public.player_marks (profile_id, game_id, mark) values ${list.map((m) => `('${who}', '${g}', '${m}')`).join(', ')}`;
await as(P, mark(P, ['got:gear.sword', 'recruited:units.leda']));
await as(P, mark(P, ['got:gear.sword', 'got:gear.bow']) + ' on conflict do nothing');
const p = await play(P);
check(JSON.stringify([...p.marks].sort()) === JSON.stringify(['got:gear.bow', 'got:gear.sword', 'recruited:units.leda']) && p.links.length === 2, 'marks and links come in one answer', JSON.stringify(p));
check((await play(P, other)).marks.length === 0 && (await play(Q)).marks.length === 0, "never another game's, or another player's");
await stopped(null, mark(P, ['x']), 'a visitor marks', /row-level security|permission denied/);
for (const [who, name] of people.slice(1)) {
  await stopped(who, mark(P, ['x']), `${name} marks for someone else`, /row-level security/);
  await stopped(who, `delete from public.player_marks where profile_id = '${P}'`, `${name} takes someone's marks away`);
}
const logged = async (kind, who) => Number((await db.query(`select count(*) as n from public.write_log where kind = '${kind}' and who = '${who}'`)).rows[0].n);
const before = await logged('mark', P);
await as(P, mark(P, Array.from({ length: 1500 }, (_, i) => `m${i}`)));
check(await logged('mark', P) === before + 1, 'a long list sent at once counts as one save');
await as(P, mark(P, ['m1']) + ' on conflict do nothing');
check(await logged('mark', P) === before + 1, 'sending what is there already counts as none');
check((await play(P)).marks.length === 1503, 'more than 1,000 marks all come back');

// The caps ------------------------------------------------------------------------------------------------------------
await as(Q, mark(Q, Array.from({ length: 5000 }, (_, i) => `q${i}`)));
await stopped(Q, mark(Q, ['one-more']), 'mark 5,001', /5,000/);
await as(Q, mark(Q, ['one-more'], other));
ok('another game has room of its own');
await as(Q, `delete from public.player_marks where profile_id = '${Q}' and game_id = '${gid}' and mark = 'q1'`);
await as(Q, mark(Q, ['one-more']));
ok('one taken away makes room for one');
await db.exec(`delete from public.write_log; insert into public.write_log (who, kind) select '${P}', 'mark' from generate_series(1, 1200); insert into public.write_log (who, kind) select '${P}', 'link' from generate_series(1, 300);`);
await stopped(P, mark(P, ['fast']), 'save 1,201 in an hour', /Slow down/);
await as(P, `delete from public.player_marks where profile_id = '${P}' and mark = 'm1'`);
ok('taking a mark away is never stopped');
await stopped(P, save([l(ANNA, BOW)]), '301 link saves in an hour', /Slow down/);
await db.exec(`delete from public.write_log`);
await db.exec(`insert into public.cards (id, game_id, block_key, slug, position) select ('bbbbbbbb-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, '${gid}', 'gear', 'g' || n, n from generate_series(1, 501) n`);
const many = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => l(LEDA, `gear.g${from + i}`));
for (const [from, to] of [[1, 200], [201, 400], [401, 498]]) await as(P, save(many(from, to)));
await stopped(P, save(many(499, 499)), 'link 501', /500 things/);
await as(P, save([], many(2, 2)));
ok('at the limit, taking apart on its own goes through');
await as(P, save(many(2, 2)));
await as(P, save(many(499, 499), many(1, 1)));
ok('one apart and one together in the same save fits');
await db.exec(`insert into public.player_marks (profile_id, game_id, mark) values ('${Q}', '${gid}', 'by-hand')`);
ok('the SQL Editor is not a player: no cap');

// Going away ----------------------------------------------------------------------------------------------------------
await db.exec(`delete from public.cards where id = '${CARDS.ANNA}'`);
check(!(await rows()).includes(CARDS.ANNA), 'an entry that is deleted takes its links with it');
await db.exec(`delete from auth.users where id = '${P}'`);
check(await rows() === '[]', 'an account that goes takes its links with it');

// The tidy-ups --------------------------------------------------------------------------------------------------------
const cols = (await db.query(`select a.attname from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey) where c.contype = 'p' and c.conrelid = 'public.chat_thread_marks'::regclass`)).rows.map((r) => r.attname);
check(cols.join() === 'id' && (await db.query(`select 1 from pg_constraint where conname = 'chat_thread_marks_unique'`)).rows.length === 1, 'chat marks have a key, and still one row a chat', cols.join());
check((await db.query(`select public.is_seed('5eed0000-0000-4000-8000-000000000001') as yes, public.is_seed('${Q}') as no`)).rows.every((r) => r.yes && !r.no), 'is_seed answers as before');
