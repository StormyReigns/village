// Checks the rights form as the site's server sends it, and that a picture staff restored stays (20270125000000_rights_form.sql, then
// 20270126000000_rights_form_after.sql) on an in-memory Postgres: who may send what, the counts, and the older ways in before and after.
// Usage: node supabase/tests/rights-form-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270125000000_rights_form.sql', after = '20270126000000_rights_form_after.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
  grant usage on schema auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1).rows?.[0]; } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// U adds the pictures; A, B, C, D play; K joined today; S started a game; M is a mod of fw, N of oot; V an ArchMod; F the Founder (Admin).
const id = (n) => [8, 4, 4, 4, 12].map((k) => n.repeat(k)).join('-');
const people = { U: id('1'), A: id('2'), B: id('3'), C: id('4'), K: id('5'), S: id('6'), M: id('7'), N: id('8'), V: id('9'), F: id('a'), D: id('b') };
const { U, A, B, C, K, S, M, N, V, F, D } = people;
await db.exec(`
  insert into auth.users (id) values ${Object.values(people).map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '1 year' where id <> '${K}';
  insert into public.games (id, title, short_title, status, preset) values ('fw', 'Fortune''s Weave', 'Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'Ocarina', 'live', 'tactics-rpg'), ('zed', 'Zed Quest', 'Zed', 'draft', 'custom');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${V}', null, null), ('${M}', 'fw', now()), ('${N}', 'oot', now()), ('${S}', 'zed', null);
  update public.profiles set is_founder = true where id = '${F}';
  insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('fw', 'units', 'Units', 'Units', 'Users', 1);
  insert into public.game_blocks (game_id, block_key, page_key, title, type, icon) values ('fw', 'units', 'units', 'Units', 'characters', 'Users');
`);
const SERVER = 'server', q = async (text) => (await db.query(text)).rows;
const as = (who, text, headers) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who === SERVER ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== SERVER ? who : ''}', true), set_config('request.headers', '${headers ? JSON.stringify(headers) : ''}', true);`);
  return (await tx.query(text)).rows;
});
const attempt = (who, text, headers) => as(who, text, headers).then((r) => r[0]?.r ?? r, (e) => e.message);
const refused = async (who, text, m, why = /permission denied|row-level security/) => { const r = await attempt(who, text); is(typeof r === 'string' && why.test(r), m, r); };
let n = 0;
const uuid = (k) => `${String(k).padStart(8, '0')}-0000-4000-8000-000000000000`;
const picture = async () => { const f = `fw/${U}/${uuid(++n)}.webp`; await db.exec(`insert into storage.objects (bucket_id, name) values ('guide-pictures', '${f}')`); return `guide-pictures/${f}`; };
const lit = (x) => (x === undefined || x === null ? 'null' : `'${String(x).replaceAll("'", "''")}'`);
let device = 1000, net = 0;
const nextNet = () => `203.0.${Math.floor(++net / 250)}.${net % 250 + 1}`;
const words = (o) => `${lit(o.name ?? 'Rita Holder')}, ${lit(o.email ?? 'rita@studio.example')}, ${lit(o.work ?? 'The key art')}, ${lit(o.place ?? 'On a page')}, ${lit(o.statement ?? 'It is mine.')}, ${lit('device' in o ? o.device : uuid(++device))}, ${lit(o.ref)}, null, null`;
// As today's site sends it, and as the site's server does.
const old = (o = {}) => `select public.raise_rights_concern(${words(o)}) r`;
const sent = (o = {}) => `select public.send_rights_form(${words(o)}, ${lit('net' in o ? o.net : nextNet())}, ${o.checked === undefined ? true : o.checked}) r`;
const quick = (ref) => `select public.raise_concern(${lit(ref)}) r`;
const pic = async (ref) => (await q(`select state, cleared_at is not null c from public.concern_pictures where ref = '${ref}'`))[0];
const shown = async (ref) => !(await as(null, `select 1 from public.pictures_out() where ref = '${ref}'`)).length;
const newest = async (ref) => (await q(`select id from public.concerns where ref = '${ref}' order by id desc limit 1`))[0].id;
const decide = async (who, ref, what) => as(who, `select public.decide_concern(${await newest(ref)}, '${what}')`);
const told = async (ref) => Number((await q(`select count(*) n from public.inbox where type = 'concern_new' and profile_id = '${V}' and payload ->> 'key' = '${ref}'`))[0].n);
const tomorrow = () => db.exec(`delete from public.write_log`);
const all = () => q(`select jsonb_build_array((select jsonb_agg(to_jsonb(c) order by id) from public.concerns c), (select jsonb_agg(to_jsonb(x) - 'cleared_at' order by ref) from public.concern_pictures x), (select count(*) from public.inbox), (select count(*) from public.mod_log))::text t`).then((r) => r[0].t);

console.log('Running it');
// From before: restored; removed, then restored; taken back by whoever raised it; blurred; one nobody decided.
const [r1, r2, r3, r4, r5] = [await picture(), await picture(), await picture(), await picture(), await picture()];
await as(null, old({ ref: r1 })); await decide(V, r1, 'restore'); await as(null, old({ ref: r2 })); await decide(V, r2, 'remove'); await decide(V, r2, 'restore');
for (const who of [A, B, C]) await as(who, quick(r3)); for (const c of await q(`select id, reporter_id w from public.concerns where ref = '${r3}'`)) await as(c.w, `select public.undo_concern(${c.id})`);
await as(null, old({ ref: r4 })); await as(A, quick(r5));
const was = await all();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.keys(r).length === 5 && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await all() === was, 'it decides, sends and logs nothing');
is((await Promise.all([r1, r2, r3, r4, r5].map(async (r) => Number((await pic(r)).c)))).join('') === '11000', 'what staff restored before counts, also after a removal; what they never restored doesn’t');
await tomorrow();

console.log('Restored stays');
for (const [ref, m] of [[r1, 'restored before this'], [r2, 'removed, then restored']]) {
  const had = await told(ref), f = await attempt(SERVER, sent({ ref })); is(f.blurred === false && await shown(ref), `${m}: a new form leaves it in sight`, f); is(await told(ref) === had + 1, '...and staff hear of it');
  for (const who of [A, B, C, D]) await as(who, quick(ref)); is(await shown(ref), '...and so do four quick ones');
  const mineToo = await attempt(D, old({ ref })); is(mineToo.blurred === false && await shown(ref), '...and a form from someone signed in', mineToo);
}
const p1 = await picture(); let f = await attempt(SERVER, sent({ ref: p1 })); is(f.blurred === true && !(await shown(p1)), 'one staff never looked at blurs at once', f);
f = await attempt(SERVER, sent({ ref: p1 })); is(f.blurred === true, 'a second form on it says so too', f);
await decide(M, p1, 'restore'); is((await pic(p1)).c && (await attempt(SERVER, sent({ ref: p1 }))).blurred === false && await shown(p1), "a game's mod restores it: it stays");
await decide(V, p1, 'swap'); is(!(await pic(p1)).c, 'staff can still swap it'); await decide(V, p1, 'restore'); is((await pic(p1)).c && await shown(p1), '...and restore it once more');
await as(M, `select public.blur_picture('${p1}')`); is(!(await shown(p1)) && !(await pic(p1)).c, 'and blur it themselves'); await decide(V, p1, 'remove'); is((await attempt(SERVER, sent({ ref: p1 }))).blurred === true && (await pic(p1)).state === 'removed', '...and a form about a removed one changes nothing');
const p2 = await picture(); for (const who of [A, B]) await as(who, quick(p2)); is(await shown(p2), 'two quick ones: in sight'); await as(C, quick(p2)); is(!(await shown(p2)), 'a third blurs it, as before');
await decide(V, p2, 'restore'); await as(D, quick(p2)); await as(D, `select public.undo_concern(${await newest(p2)})`); is((await pic(p2)).c, 'someone taking theirs back doesn’t undo what staff said');
const p4 = await picture(); for (const who of [A, B, C]) await as(who, quick(p4)); const blurred = !(await shown(p4)); for (const c of await q(`select id, reporter_id w from public.concerns where ref = '${p4}'`)) await as(c.w, `select public.undo_concern(${c.id})`);
is(blurred && await shown(p4) && !(await pic(p4)).c && (await attempt(SERVER, sent({ ref: p4 }))).blurred === true, 'one that came back because everyone took theirs back was never decided: a form still blurs it');
await tomorrow();

console.log('Who may');
const NOT = [[null, 'a visitor'], [A, 'a stranger'], [S, "a new game's starter"], [M, "a game's mod"], [V, 'an ArchMod'], [F, 'the Admin']];
const before = async () => (await q(`select count(*) n from public.concerns`))[0].n, still = await before();
for (const [who, m] of NOT) {
  await refused(who, sent({ ref: r5 }), `${m} can't send it as the server does`);
  for (const t of [`select public.keep_rights_form(${words({ ref: r5 })}, null, null, true)`, `select public.concern_address_of('203.0.113.9')`, `update public.concern_pictures set cleared_at = null`, `update public.concern_pictures set cleared_at = now(), state = 'shown'`, `insert into public.concern_pictures (ref, state) values ('x', 'blurred')`, `delete from public.concern_pictures`,
    `insert into public.concerns (kind, ref) values ('quick', '${r5}')`, `update public.concerns set decision = 'restore'`, `delete from public.concerns`, `select salt from public.concern_salt`, `delete from public.write_log`]) await refused(who, t, `...or ${t.slice(0, 54)}...`, /permission denied|row-level security/).catch(() => {});
}
is(await before() === still && (await pic(r5)).state === 'shown', 'and nothing came of it'); await refused(SERVER, `select public.keep_rights_form(${words({ ref: r5 })}, null, null, true)`, 'the server has the one way in');

console.log('From a visitor nobody checked');
for (const [m, send] of [["today's site", (o) => attempt(null, old(o), { 'x-forwarded-for': nextNet() })], ['the server, when it couldn’t look', (o) => attempt(SERVER, sent({ ...o, checked: false }))], ['the server, saying nothing of it', (o) => attempt(SERVER, sent({ ...o, checked: null }))]]) {
  const p = await picture(), had = await before(); const r = await send({ ref: p }); is(r.id > 0 && r.blurred === false && await shown(p) && await told(p) === 1 && await before() == Number(had) + 1, `${m}: it reaches staff, who blur it`, r);
}
const p3 = await picture(); is((await attempt(A, old({ ref: p3 }))).blurred === true, 'signed in, it blurs at once as before');
is((await q(`select reporter_id r from public.concerns where ref = '${p3}'`))[0].r === A, '...with who sent it');
for (const [o, m, why] of [[{ name: ' ' }, 'a name', /your name/], [{ email: 'rita' }, 'an email', /email/], [{ work: '' }, 'the work', /which work/], [{ place: '' }, 'where it shows', /where it shows/], [{ statement: '' }, 'the statement', /statement/], [{ device: null }, 'a device', /Reload/], [{ ref: 'https://x.test/a.png' }, 'a picture of ours', /isn't one of/]]) await refused(SERVER, sent(o), `it needs ${m}`, why);

console.log('Counts');
const times = async (k, make, who = SERVER) => { let good = 0, last; for (let i = 0; i < k; i++) { const r = await attempt(who, make(i)); if (typeof r === 'string') last = r; else good++; } return [good, last]; };
const about = async (k, make, who) => { const refs = []; for (let i = 0; i < k; i++) refs.push(await picture()); let blurred = 0, kept = 0; for (const ref of refs) { const r = await attempt(who ?? SERVER, make(ref)); if (r.id) kept++; if (r.blurred) blurred++; } return [kept, blurred].join(); };
await tomorrow(); let [good, last] = await times(6, () => sent({ device: uuid(7) })); is(good === 5 && /5 forms today/.test(last), '5 a day from one device', [good, last]);
await tomorrow(); [good, last] = await times(21, () => sent({ net: '198.51.100.7' })); is(good === 20 && /5 forms today/.test(last), '20 from one address, whatever the device says', [good, last]);
is((await attempt(SERVER, sent({ net: '198.51.100.8' }))).id > 0, '...and another still can');
await tomorrow(); [good] = await times(21, (i) => sent({ net: `2001:db8:1:2::${i + 1}` })); is(good === 20, 'one home’s many IPv6 addresses are one', good);
is((await q(`select public.concern_address_of('198.51.100.7') a`))[0].a === (await db.transaction(async (tx) => { await tx.exec(`select set_config('request.headers', '{"x-forwarded-for":"198.51.100.7, 10.0.0.1"}', true)`); return (await tx.query('select public.concern_address() a')).rows; }))[0].a, 'an address counts the same by both ways in');
for (const bad of ['nonsense', '', null, "1.2.3.4'; --", 'x'.repeat(5000)]) { const r = await attempt(SERVER, sent({ net: bad })); is(r.id > 0, `an address that can't be read (${String(bad).slice(0, 12)}) loses no form`, r); }
is(!JSON.stringify(await q(`select * from public.write_log`)).includes('198.51') && !(await all()).includes('198.51'), 'no address is kept as it is');
await tomorrow(); is(await about(4, (ref) => sent({ ref, net: '198.51.100.7' })) === '4,3', '3 pictures a day blur for one address; the fourth form reaches staff'); is((await attempt(SERVER, sent({ ref: await picture() }))).blurred === true, '...and someone else’s blurs');
await tomorrow(); is(await about(4, (ref) => old({ ref }), D) === '4,3', '3 for one account'); await tomorrow(); is(await about(4, (ref) => sent({ ref, net: null, device: uuid(8) })) === '4,3', '3 for one device with no address');
await tomorrow(); is(await about(31, (ref) => sent({ ref })) === '31,30', '30 a day in all');
await tomorrow(); [good, last] = await times(51, () => sent({ checked: false })); is(good === 50 && /very busy/.test(last), '50 a day nobody checked', [good, last]); is(/very busy/.test(await attempt(null, old({}))), '...by the older way too'); is((await attempt(B, old({}))).id > 0, '...and someone signed in');
[good, last] = await times(201, () => sent()); is(good === 200 && /very busy/.test(last), '200 a day that were, however many weren’t', [good, last]);

console.log('Once the new site is live');
await tomorrow(); const kept = await all();
for (const when of ['running the second file', 'running it again']) { const r = await run(after); is(r && Object.values(r).length === 3 && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await all() === kept, 'it changes nothing that was sent'); await refused(null, old({ ref: await picture() }), 'a visitor no longer sends it past the site');
is((await attempt(SERVER, sent({ ref: await picture() }))).blurred === true, 'the server does'); is((await attempt(B, old({ ref: await picture() }))).blurred === true, 'and someone signed in, as before');
await run(mine); await refused(null, old(), 'the first file run again doesn’t open it');
for (const f of files.filter((f) => f > after)) await run(f);
