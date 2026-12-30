// Checks sheets (20270112000000_sheets.sql) and Pokopia's Planner Page (20270112100000_pokopia_planner.sql) on an in-memory
// Postgres with the same stubs as my-map-check.mjs: only the owner reads, saves and deletes a sheet, a link shows a shared one
// and nothing else, what's kept is rebuilt from checked parts, a shared one can be reported and taken down, and party plans
// and every other kind of report work as before.
// Usage: node supabase/tests/sheets-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const read = (part) => readFileSync(join(process.argv[2], files.find((f) => f.includes(part))), 'utf8');
const check = (yes, m, more = '') => { console.log(yes ? `  ok   ${m}` : `  FAIL ${m} ${more}`); if (!yes) process.exitCode = 1; };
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
const changed = ['flag_game()', 'handle_report(bigint, boolean, text)', 'report_notify(public.flags)', 'report_place(public.flags)', 'staff_reports()', 'log_mod_action()'];
const defs = async () => Object.fromEntries(await Promise.all(changed.map(async (f) => [f, (await db.query(`select replace(pg_get_functiondef('public.${f}'::regprocedure), E'\\r', '') as d`)).rows[0].d])));
let old;
for (const f of files) {
  if (f.includes('_sheets.sql')) old = await defs();
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const truths = (r, n) => Object.values(r).length === n && Object.values(r).every((v) => v === true);
const now = await defs();
const gone = changed.flatMap((f) => old[f].split('\n').filter((l) => !now[f].split('\n').includes(l)).map((l) => l.trim()));
check(gone.length === 12, 'only the lines it means to change changed', `${gone.length}\n${gone.join('\n')}`);
const readout = (await db.exec(read('_sheets.sql').replace(/\r?\n/g, '\r\n'))).at(-1).rows[0];
check(truths(readout, 8), 'it runs twice, and its readout is all true', JSON.stringify(readout));
check(JSON.stringify(await defs()) === JSON.stringify(now), 'the second run changes nothing');

// People, games, entries ---------------------------------------------------------------------------------------------------
const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}')`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { const r = await as(uid, sql); check(true, label); return r; } catch (e) { check(false, label, e.message); } };
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const start = async (who, title, short) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
const gid = await start(S, 'Hollow Spire', 'Spire'), other = await start(X, 'Other Tower', 'Tower');
const card = (n) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`, FAR = card(9999);
await db.exec([gid, other].map((g) => `insert into public.app_pages (game_id, page_key, title, short, position) values ('${g}', 'land', 'Land', 'Land', 50);`).join('')
  + `insert into public.game_blocks (game_id, block_key, page_key, type, title, position, plan_setup) values ('${gid}', 'folk', 'land', 'characters', 'Folk', 0, null),
    ('${gid}', 'party', 'land', 'planner', 'Party', 1, '{"roster":"folk"}'), ('${other}', 'far', 'land', 'items', 'Far', 0, null);
  insert into public.cards (id, game_id, block_key, slug, position) select ('aaaaaaaa-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, '${gid}', 'folk', 'f' || n, n from generate_series(1, 600) n;
  insert into public.cards (id, game_id, block_key, slug, position) values ('${FAR}', '${other}', 'far', 'inn', 0);
  update public.moderators set appointed_at = now() where profile_id = '${S}';
  update public.profiles set display_name = 'Juniper' where id = '${P}';`);
const all = async () => JSON.stringify((await db.query('select * from public.player_sheets order by id')).rows) + JSON.stringify((await db.query('select id, sheet_id, status from public.flags order by id')).rows);
const stopped = async (uid, sql, label, word) => {
  const was = await all(); let why = 'no row was theirs';
  try { const r = await as(uid, sql); if (r.affectedRows || r.rows.length) why = ''; } catch (e) { why = e.message; }
  check(why && (!word || word.test(why)) && (await all()) === was, `${label} (stopped)`, `"${why}"`);
};
const id = 'bbbbbbbb-0000-4000-8000-000000000001', two = 'bbbbbbbb-0000-4000-8000-000000000002';
const save = (p, version = null, { i = id, g = gid, b = 'folk' } = {}) => `select public.save_sheet('${i}', '${g}', '${b}', ${q(p)}, ${version}) as v`;
const own = async (uid) => (await as(uid, 'select id, title, sheet, version, shared, hidden_at from public.player_sheets order by id')).rows;
const seen = async (uid, i = id) => (await as(uid, `select public.shared_sheet('${i}') as s`)).rows[0].s;
const share = (on, i = id) => `select public.share_sheet('${i}', ${on})`;
const farm = { title: '  Farm\n plan ', own: [{ key: 'w1', name: 'Which farm', chips: [{ key: 'n', name: 'North', x: 1 }, { key: 's', name: 'South' }], x: 1 }, { key: 'p1', name: 'Purpose' }],
  rows: [{ card: card(2).toUpperCase(), set: { w1: ['s', 'n', 'n', 'zz'], gone: ['n'], p1: 'n' }, note: 'x' }, { card: card(1) }, { card: FAR }],
  columns: ['field:Favorites', 'own:w1', 'field:Favorites', 'own:nope', 'nonsense', 5], group: 'own:w1', sort: { by: 'name', down: true, x: 1 }, extra: 1 };

// Saving -------------------------------------------------------------------------------------------------------------------
await stopped(null, save(farm), 'a visitor saving', /permission denied/);
check((await works(P, save(farm), 'a player makes a sheet')).rows[0].v === 1, 'version 1');
const [one] = await own(P);
const same = (a, b) => { const flat = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(flat) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])]))) : v); return JSON.stringify(flat(a)) === JSON.stringify(flat(b)); };
check(one.title === 'Farm plan' && !one.shared && same(one.sheet, { own: [{ key: 'w1', name: 'Which farm', chips: [{ key: 'n', name: 'North' }, { key: 's', name: 'South' }] }, { key: 'p1', name: 'Purpose', chips: [] }],
  rows: [{ card: card(2), set: { w1: ['n', 's'] } }, { card: card(1) }], columns: ['field:Favorites', 'own:w1'], group: 'own:w1', sort: { by: 'name', down: true } }), 'kept in order, tidied, nothing extra, private', JSON.stringify(one));
const plain = { title: 'Farm', rows: [{ card: card(1) }], own: [] };
check((await works(P, save(plain, 1), 'saving again')).rows[0].v === 2 && (await own(P)).length === 1, 'is the same sheet, version 2');
await stopped(P, save(farm, 1), 'a save from an old copy', /another device/); await stopped(P, save(farm), 'making it a second time', /another device/);
await stopped(P, save(plain, 3, { i: two }), 'saving one that was deleted', /any more/);
await stopped(X, save(plain, 2), "saving over someone else's", /isn't yours/); await stopped(X, save(plain), "making one with someone else's id", /isn't yours/);
await works(P, save(plain, 2, { g: other, b: 'far' }), 'a save that names another game');
check((await db.query(`select game_id, block_key from public.player_sheets where id = '${id}'`)).rows[0].game_id === gid, 'stays in its own');
const chips = (n, name = 'x') => Array.from({ length: n }, (_, i) => ({ key: `c${i}`, name }));
for (const [p, label, word] of [
  [[], 'a list', /isn't a sheet/], [{ own: [] }, 'one with no rows', /isn't a sheet/], [{ rows: [], own: {} }, 'columns that are not a list', /isn't a sheet/],
  [{ rows: [{ card: 'x' }] }, 'a row that is not an entry', /isn't in this game/], [{ rows: [5] }, 'a row that is a number', /isn't in this game/],
  [{ rows: [{ card: card(1) }, { card: card(1) }] }, 'an entry twice', /twice/], [{ rows: Array.from({ length: 501 }, (_, i) => ({ card: card(i + 1) })) }, '501 rows', /500 rows/],
  [{ rows: [], own: chips(13) }, '13 columns', /12 columns/], [{ rows: [], own: [{ key: 'a', name: '' }] }, 'a column with no name', /40 characters/],
  [{ rows: [], own: [{ key: 'a', name: 'x'.repeat(41) }] }, 'a long column name', /40 characters/], [{ rows: [], own: [{ key: 'a', name: 'A' }, { key: 'a', name: 'B' }] }, 'a key twice', /name of 40/],
  [{ rows: [], own: ['x'] }, 'a column that is words', /name of 40/], [{ rows: [], own: [{ key: 'a', name: 'A', chips: chips(41) }] }, '41 chips', /40 chips/],
  [{ rows: [], own: [{ key: 'a', name: 'A', chips: chips(1, 'x'.repeat(31)) }] }, 'a long chip', /30 characters/], [{ rows: [], own: [{ key: 'a', name: 'A', chips: chips(1, { a: 1 }) }] }, 'a chip that is not words', /30 characters/],
  [{ rows: [], title: 'x'.repeat(61) }, 'a long name', /60 characters/], [{ rows: [], junk: 'x'.repeat(300001) }, 'one far too big', /isn't a sheet/]]) await stopped(P, save(p, 3), label, word);
await stopped(P, `select public.save_sheet('${id}', '${gid}', 'folk', null, 3)`, 'nothing at all', /isn't a sheet/);
await stopped(P, save(plain, null, { i: two, b: 'party' }), 'a sheet of a Planner', /isn't in this game/); await stopped(P, save(plain, null, { i: two, b: 'nope' }), 'a sheet of no Block', /isn't in this game/);
const cols = Array.from({ length: 12 }, (_, i) => ({ key: `o${i}`, name: 'x'.repeat(40), chips: chips(40, 'x'.repeat(30)) }));
const big = { title: 'Big', own: cols, rows: Array.from({ length: 500 }, (_, i) => ({ card: card(i + 1), set: Object.fromEntries(cols.map((c) => [c.key, ['c1', 'c2']])) })) };
const t = performance.now(); await works(P, save(big, 3), 'the biggest sheet there can be');
console.log(`       (${Math.round(performance.now() - t)} ms)`);
check((await own(P))[0].sheet.rows.length === 500, 'keeps all 500 rows'); await works(P, save(farm, 4), 'back to the farm plan');

// Private, then shared -----------------------------------------------------------------------------------------------------
const people = [[null, 'a visitor'], [X, 'another player'], [S, "the game's moderator"]];
await stopped(null, 'select id from public.player_sheets', 'a visitor reading the table', /permission denied/);
for (const [who, name] of people) check((await seen(who)) === null && (!who || (await own(who)).length === 0), `${name} sees nothing of a private sheet`);
const direct = [[`insert into public.player_sheets (id, profile_id, game_id, block_key, title, sheet, shared) values ('${two}', '${X}', '${gid}', 'folk', 'x', '{}', true)`, 'adding a row'],
  [`update public.player_sheets set shared = true where id = '${id}'`, 'sharing it'], [`update public.player_sheets set hidden_at = null where id = '${id}'`, 'changing it'], [`delete from public.player_sheets where id = '${id}'`, 'deleting it']];
const byHand = async (when) => { for (const [who, name] of people) for (const [sql, what] of direct) await stopped(who, sql, `${name} ${what} by hand${when}`); };
await byHand('');
for (const [sql, what] of direct.slice(0, 3)) await stopped(P, sql, `its owner ${what} by hand`, /permission denied/);
await stopped(P, `select hidden_by from public.player_sheets`, 'its owner asking who took it down', /permission denied/);
await stopped(X, share(true), "sharing someone else's", /Save your sheet/); await stopped(null, share(true), 'a visitor sharing', /permission denied/);
const report = (who, i = id) => `insert into public.flags (sheet_id, reason, reporter_id) values ('${i}', 'rude', '${who}')`;
await stopped(X, report(X), 'reporting a private sheet', /isn't shared/);
await works(P, share(true), 'its owner shares it');
for (const [who, name] of people) { const s = await seen(who); check(s?.maker === 'Juniper' && s.title === 'Farm plan' && s.block === 'folk' && s.sheet.rows.length === 2 && !JSON.stringify(s).includes(P), `${name} opens the link, with no account id`, JSON.stringify(s)); check(!who || (await own(who)).length === 0, `${name} still finds nothing in the table`); }
await byHand(' while shared'); await stopped(X, save(plain, 5), 'another player saving it while shared', /isn't yours/);
await works(P, save({ ...farm, title: 'Newer' }, 5), 'its owner moves on'); check((await seen(null)).title === 'Newer', 'and the link shows the newest');
await db.exec(`update public.games set status = 'archived' where id = '${gid}'`); check((await seen(null)) === null, 'an archived game closes its links');
await stopped(P, save(farm, 6), 'and saves nothing', /isn't in this game/); await db.exec(`update public.games set status = 'draft' where id = '${gid}'`);
await works(P, share(false), 'private again'); check((await seen(null)) === null, 'and the link is closed'); await works(P, share(true), 'shared again');

// Muted --------------------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.mutes (profile_id, game_id, reason, muted_by, by_village) values ('${P}', '${gid}', 'Rude', '${S}', false)`);
check((await seen(null)) === null, "a muted player's link shows nothing"); await works(P, save(farm, 6), 'they can still save'); await works(P, share(false), 'and make it private');
await stopped(P, share(true), 'but not share', /muted/); await db.exec('update public.mutes set lifted_at = now()'); await works(P, share(true), 'until it is lifted'); check((await seen(null)) !== null, 'and the link is back');

// Reported -----------------------------------------------------------------------------------------------------------------
const flag = async (i = id) => (await db.query(`select id, game_id, status from public.flags where sheet_id = '${i}' order by id`)).rows;
await stopped(null, report(X), 'a visitor reporting', /./); await works(X, report(X), 'another player reports it'); await stopped(X, report(X), 'twice', /duplicate/);
await stopped(X, `insert into public.flags (sheet_id, message_id, reason, reporter_id) values ('${id}', 1, 'rude', '${X}')`, 'one report on two things', /one_target|foreign key/);
await works(S, report(S), 'and a moderator');
await works(S, save(plain, null, { i: two }), 'the moderator has a sheet'); await works(S, share(true, two), 'shared'); await works(X, report(X, two), 'and reported too');
const staff = async (uid) => (await as(uid, 'select * from public.staff_reports()')).rows;
const rows = (await staff(S)).filter((r) => r.sheet_id);
check(rows.length === 2 && rows.every((r) => r.sheet_id === id && r.game_id === gid && r.author_name === 'Juniper' && r.can_act && r.body === 'Farm plan: Which farm (North, South) · Purpose' && !r.hidden), "staff see its words and whose it is, and none about their own", JSON.stringify(rows));
check((await as(S, 'select id from public.flags')).rows.length === 2, 'nor in the table'); check((await as(P, 'select id from public.flags')).rows.length === 0, 'its owner sees no report');
const mail = (await db.query(`select profile_id, type, payload from public.inbox where type in ('report_new', 'report_sent')`)).rows;
check(mail.some((m) => m.type === 'report_sent' && m.profile_id === X && /a shared sheet/.test(m.payload.where)), 'the reporter hears it was sent');
const [f1] = await flag(), [f2] = await flag(two);
check(mail.some((m) => m.type === 'report_new' && m.profile_id === S && m.payload.flag === f1.id) && !mail.some((m) => m.type === 'report_new' && m.profile_id === S && m.payload.flag === f2.id), 'staff are told, not the one it is about');
const handle = (f, hide, why = 'Rude words') => `select public.handle_report(${f}, ${hide}, '${why}')`;
for (const [who, name] of [[X, "another game's starter"], [P, 'its owner']]) await stopped(who, handle(f1.id, true), `${name} handling it`, /isn't yours to handle/);
await stopped(S, handle(f2.id, false), 'a moderator handling one about their own sheet', /isn't yours to handle/);
await stopped(S, `update public.flags set status = 'dismissed', handled_by = '${S}' where id = ${f2.id}`, 'or by hand');
await works(S, handle(f1.id, true), 'the moderator takes the link down');
check((await flag()).every((f) => f.status === 'resolved') && (await flag(two))[0].status === 'open', 'which closes both reports on it, and none on another sheet');
check((await seen(null)) === null && (await own(P))[0].hidden_at !== null, 'the link is closed, and its owner can see why');
const log = (await db.query(`select action, target, ref from public.mod_log where ref = '${id}' order by id`)).rows;
check(log.length === 2 && log.some((l) => l.action === 'sheet_hidden') && log.every((l) => l.target === P), "it's in the moderators' log, once each", JSON.stringify(log));
await stopped(P, share(true), 'its owner sharing it again', /took this sheet's link down/); await works(P, save(farm, 7), 'they keep it, and can save it'); check((await seen(null)) === null, 'and the link stays closed');
await works(P, save(farm, null, { i: card(5) }), 'another sheet of theirs'); await works(P, `delete from public.player_sheets where id = '${card(5)}'`, 'deleted by its owner'); check((await own(P)).length === 1, 'is gone, and only that one');

// Everything else as before ------------------------------------------------------------------------------------------------
await db.exec(`insert into public.chat_messages (scope, game_id, body, author_id) values ('game', '${gid}', 'Hello there', '${P}')`);
const mid = (await db.query(`select max(id) as id from public.chat_messages`)).rows[0].id;
await works(X, `insert into public.flags (message_id, reason, reporter_id) values (${mid}, 'spam', '${X}')`, 'a message is reported');
const m = (await staff(S)).find((r) => r.message_id === mid); check(m?.body === 'Hello there' && m.author_name === 'Juniper' && m.sheet_id === null, 'staff see it as before', JSON.stringify(m));
await works(S, handle(m.id, true), 'and hide it'); check((await db.query(`select removed_at from public.chat_messages where id = ${mid}`)).rows[0].removed_at && (await flag(two))[0].status === 'open', 'the message only');
check((await db.query(`select count(*)::int as n from public.mod_log where action = 'message_hidden'`)).rows[0].n === 1, 'and it is logged');
await works(P, `select public.save_party_plan('${gid}', 'party', '', ${q({ party: [{ card: card(1) }] })})`, 'a party plan saves'); check((await as(P, 'select plan from public.party_plans')).rows[0].plan.party.length === 1, 'as before');

// Limits -------------------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.player_sheets (id, profile_id, game_id, block_key, title, sheet) select gen_random_uuid(), '${P}', '${gid}', 'folk', 'x', '{"rows":[],"own":[]}' from generate_series(1, 49)`);
await stopped(P, save(plain, null, { i: card(6) }), 'the 51st sheet', /50 sheets/); await works(P, save(plain, 8), 'saving one they have');
await db.exec(`insert into public.write_log (who, kind) select '${P}', 'sheet' from generate_series(1, 600)`); await stopped(P, save(plain, 9), 'the 601st save in an hour', /Slow down/); await works(X, save(plain, null, { i: card(7) }), "someone else's save");
await db.exec(`insert into public.write_log (who, kind) select '${X}', 'sheet_share' from generate_series(1, 60)`); await stopped(X, share(true, card(7)), 'the 61st share in an hour', /Slow down/); await works(X, share(false, card(7)), 'going private is never held back');
await db.exec(`delete from auth.users where id = '${X}'`); check((await db.query(`select count(*)::int as n from public.player_sheets where id = '${card(7)}'`)).rows[0].n === 0, 'an account that goes takes its sheets with it');

// A number column, and what's been shared (20270116000000_sheet_numbers.sql) -------------------------------------------------
// The first file was run a second time above, which put the old save_sheet back: this one goes after it, as its header says.
{
  const N = '66666666-6666-6666-6666-666666666666', M = '77777777-7777-7777-7777-777777777777';
  await db.exec(`insert into auth.users (id) values ('${N}'), ('${M}')`);
  let out;
  for (const n of ['once', 'twice']) { out = (await db.exec(read('_sheet_numbers.sql'))).at(-1).rows[0]; check(truths(out, 4), `run ${n}, its readout is all true`, JSON.stringify(out)); }
  const sid = card(20), kept = async (i = sid) => (await db.query(`select sheet from public.player_sheets where id = '${i}'`)).rows[0]?.sheet;
  const counted = { title: 'Shopping', own: [{ key: 'qty', name: 'How many', kind: 'number', chips: [{ key: 'x', name: 'Sneaked in' }] }, { key: 'farm', name: 'Farm', chips: [{ key: 'n', name: 'North' }] }],
    rows: [{ card: card(1), set: { qty: ['12'], farm: ['n'] } }, { card: card(2), set: { qty: ['2.5', '7'] } }, { card: card(3), set: { qty: ['lots'], farm: ['12'] } }, { card: card(4), set: { qty: ['1e9'] } }, { card: card(5), set: { qty: ['-3'] } }] };
  await works(N, save(counted, null, { i: sid }), 'a sheet with a number column saves');
  const k = await kept();
  check(k.own[0].kind === 'number' && k.own[0].chips.length === 0 && k.own[1].kind === undefined && k.own[1].chips.length === 1, 'a number column keeps its kind and no chips; a chip column is as before', JSON.stringify(k.own));
  check(JSON.stringify(k.rows.map((x) => x.set ?? null)) === JSON.stringify([{ qty: ['12'], farm: ['n'] }, { qty: ['2.5'] }, null, null, { qty: ['-3'] }]), 'one plain number a row is kept; words, a second number and a chip key that is a number are not', JSON.stringify(k.rows));
  await stopped(null, save(counted, null, { i: card(21) }), 'signed out, saving one', /Sign in|permission denied/);
  await stopped(M, save(counted, 1, { i: sid }), "a stranger saving over it", /isn't yours/);

  // Listed: only shared ones, never a hidden one or a muted maker's, one a player, the same signed out.
  const list = async (uid, g = gid) => (await as(uid, `select public.shared_sheets('${g}') as l`)).rows[0].l;
  check((await list(null)).every((x) => x.id !== sid), 'a private sheet is not listed');
  await works(N, share(true, sid), 'its maker shares it');
  const second = card(22);
  await works(N, save({ ...counted, title: 'Older one' }, null, { i: second }), 'a second sheet'); await works(N, share(true, second), 'shared too');
  await db.exec(`update public.player_sheets set updated_at = now() - interval '1 day' where id = '${second}'`);
  const shown = (await list(null)).filter((x) => [sid, second].includes(x.id));
  check(shown.length === 1 && shown[0].id === sid && shown[0].title === 'Shopping' && shown[0].rows === 5 && typeof shown[0].maker === 'string' && Object.keys(shown[0]).sort().join() === 'block,id,maker,rows,title',
    'signed out sees it listed: its name, its maker, its rows, and only the newest of a player', JSON.stringify(shown));
  check(JSON.stringify(await list(M)) === JSON.stringify(await list(null)), 'the same list for someone signed in');
  check((await list(null, other)).every((x) => x.id !== sid), "another game's list doesn't have it");
  check((await list(null)).length <= 6, 'six at most');
  await stopped(null, `select id from public.player_sheets`, 'signed out, reading the table itself', /permission denied/);
  check((await as(M, `select id from public.player_sheets where id = '${sid}'`)).rows.length === 0, 'a stranger reads nothing from the table itself');
  await db.exec(`update public.player_sheets set hidden_at = now() where id = '${sid}'`);
  check((await list(null)).every((x) => x.id !== sid), 'one a moderator took down is not listed');
  await db.exec(`update public.player_sheets set hidden_at = null where id = '${sid}'`);
  await works(N, share(false, sid), 'made private again'); check((await list(null)).every((x) => x.id !== sid), 'and it is off the list at once');
}

// Pokopia ------------------------------------------------------------------------------------------------------------------
let r = (await db.exec(read('pokopia_planner'))).at(-1).rows[0]; check(r.planner_page === false, 'with no Pokopia here, its file does nothing');
await db.exec(`insert into public.games (id, title, status, preset) values ('pokopia', 'Pokopia', 'live', (select preset from public.games limit 1)); insert into public.app_pages (game_id, page_key, title, short, tint, position) values ('pokopia', 'world', 'World', 'World', 'slate', 8)`);
for (const n of ['with Pokopia', 'a second time']) { r = (await db.exec(read('pokopia_planner'))).at(-1).rows[0]; check(truths(r, 2), `${n}, its readout is all true`, JSON.stringify(r)); }
check((await db.query(`select position from public.app_pages where game_id = 'pokopia' and page_key = 'planner'`)).rows[0].position === 9, 'its Planner Page comes last');
