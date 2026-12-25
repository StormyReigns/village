// Checks that the faster builder credit (20261231700000_faster_credit.sql) says exactly what the first one did
// (credit_drafts in 20261219300000_builder_credit.sql), on 1500 made-up edit histories full of odd values: blanks, values put back,
// broken stats and sections, versions with no Draft, Drafts still waiting, rolled-back and removed entries. And that it's faster,
// asks only about one builder when one is asked for, and runs twice. Usage: node supabase/tests/faster-credit-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], MINE = '20261231700000_faster_credit.sql';
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const check = (yes, m, more = '') => (yes ? ok(m) : bad(m + ' ' + more));
const read = (f) => readFileSync(join(dir, f), 'utf8');
const rows = async (sql) => (await db.query(sql)).rows;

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
// A timer's own tables aren't in this Postgres: background_load has its own check.
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql') && f < MINE && !f.includes('background_load')).sort()) {
  try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}

// Made-up histories, the same ones every run ------------------------------------------------------------------------------
let seed = 7;
const R = (n) => { seed = (seed * 48271) % 2147483647; return Math.floor((seed / 2147483647) * n); };
const P = (a) => a[R(a.length)];
const val = () => P([null, '', 'x', ' x ', 'y', false, true, 0, 5, [], {}, ['a'], { label: 'Q', text: ' t ' }, { label: 'Q', text: 't' }, { a: 1 }]);
const content = () => {
  const c = {};
  for (const k of ['name', 'icon', 'description', 'stats2']) if (R(3)) c[k] = val();
  if (R(4)) c.stats = P([{}, null, 'bad', { hp: val(), str: val() }]);
  if (R(4)) c.sections = P([[], null, 'bad', [{ label: 'A', text: P([' ', 'x', 'x ', 'y']) }], [{ label: 'A', text: 'x' }, { label: 'B', text: '', note: val() }, { text: 'no label' }, 'odd']]);
  return R(9) ? c : P([[1], 's', {}]);
};
const uid = (p, n) => p + String(n).padStart(7, '0') + '-0000-4000-8000-000000000000';
const PEOPLE = Array.from({ length: 6 }, (_, i) => uid('0', i)), GAMES = ['fw', 'oot'];
const cards = [], revs = [], drafts = [], pointers = [];
for (let i = 0; i < 1500; i++) {
  const card = uid('a', i), game = P(GAMES), mine = [];
  let last = content();
  for (let k = 0, n = 1 + R(7); k < n; k++) {
    last = R(3) ? { ...(typeof last === 'object' && !Array.isArray(last) ? last : {}), [P(['name', 'icon', 'description'])]: val() } : content();
    const draft = R(5) ? uid('d', drafts.length) : null;
    if (draft) drafts.push({ id: draft, game_id: game, status: P(['stable', 'stable', 'stable', 'open', 'removed']), author_id: P(PEOPLE), decided_at: new Date(Date.now() - R(1.2e9)).toISOString() });
    mine.push(revs.length + 1);
    revs.push({ id: revs.length + 1, card_id: card, draft_id: draft, content: last });
  }
  cards.push({ id: card, game_id: game, block_key: 'units', slug: 's' + i });
  if (R(10)) pointers.push({ card_id: card, channel: 'stable', revision_id: R(5) ? mine.at(-1) : P(mine) });
}
await db.exec(`set session_replication_role = replica;
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${PEOPLE[0]}', null), ('${PEOPLE[1]}', 'fw');`);
const fill = async (table, list, more = {}) => {
  const c = Object.keys(list[0]).join(), names = Object.keys(more).map((k) => ',' + k).join(''), values = Object.values(more).map((v) => ',' + v).join('');
  await db.query(`insert into public.${table} (${c}${names}) overriding system value select ${c}${values} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`, [JSON.stringify(list)]);
};
await fill('cards', cards);
await fill('card_revisions', revs, { summary: "'x'" });
await fill('drafts', drafts, { block_key: "'units'", kind: "'fact'", title: "'x'", content: "'{}'" });
await fill('card_pointers', pointers);
await db.exec('set session_replication_role = origin; analyze;');

// What the first one says -------------------------------------------------------------------------------------------------
const first = read('20261219300000_builder_credit.sql').replace(/\r\n/g, '\n');
await db.exec(first.slice(first.indexOf('create or replace function public.credit_drafts'), first.indexOf('revoke all on function public.credit_drafts')).replace('credit_drafts', 'first_credit'));
const ASK = {
  'every builder in every game': 'select * from public.builder_credit(null, null) order by 1, 2',
  "one game's builders": "select * from public.builder_credit('fw', null) order by 1, 2",
  'one builder everywhere': `select * from public.builder_credit(null, '${PEOPLE[2]}') order by 1, 2`,
  'one builder in one game': `select * from public.builder_credit('fw', '${PEOPLE[1]}') order by 1, 2`,
  'every entry': 'select * from public.entry_credit(null) order by 1',
  "one game's entries": "select * from public.entry_credit('oot') order by 1",
};
const was = {};
for (const [k, sql] of Object.entries(ASK)) was[k] = JSON.stringify(await rows(sql));

// The new file, twice; its own readout says true ------------------------------------------------------------------------------
for (const time of ['once', 'twice']) {
  const said = (await db.exec(read(MINE))).at(-1).rows[0];
  check(Object.values(said).every((v) => v === true), `runs ${time}, and its readout says true`, JSON.stringify(said));
}
for (const [k, sql] of Object.entries(ASK)) {
  const now = await rows(sql);
  check(now.length > 0 && JSON.stringify(now) === was[k], `${k}: the same ${now.length} rows`);
}

// Draft by Draft
const old = await rows('select * from public.first_credit(null) order by 1'), now = await rows('select * from public.credit_drafts(null) order by 1');
const fixes = old.filter((r) => !r.added), showing = fixes.filter((r) => r.live).length;
check(showing > 300 && fixes.length - showing > 300, `the histories have both kinds of fix: ${showing} still show, ${fixes.length - showing} don't`);
check(JSON.stringify(old) === JSON.stringify(now), `each of ${old.length} published Drafts is judged the same`);
for (const who of PEOPLE.slice(0, 3)) {
  const one = await rows(`select * from public.credit_drafts(null, '${who}') order by 1`);
  check(one.length > 0 && JSON.stringify(one) === JSON.stringify(old.filter((r) => r.author_id === who)), `asked for one builder, only theirs, judged the same: ${one.length}`);
}

// Speed: the quickest of three, as other checks may be running
const best = async (sql) => { let ms = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); await db.query(sql); ms = Math.min(ms, performance.now() - t); } return ms; };
const [slow, all, one] = [await best('select count(live) from public.first_credit(null)'), await best('select count(live) from public.credit_drafts(null)'), await best(`select count(live) from public.credit_drafts(null, '${PEOPLE[2]}')`)];
check(all < slow && one < all, `faster: ${slow.toFixed()} ms before, ${all.toFixed()} ms now, ${one.toFixed()} ms for one builder`);

// Who may ask
for (const role of ['anon', 'authenticated']) {
  await db.exec(`set role ${role}`);
  const reads = await db.query("select count(*)::int as n from public.builder_credit('fw', null)").then((r) => r.rows[0].n > 0, () => false);
  const inner = await db.query('select * from public.credit_drafts(null, null)').then(() => true, (e) => !/permission denied/.test(e.message));
  await db.exec('reset role');
  check(reads && !inner, `${role} reads the counts, not the inner list`);
}
