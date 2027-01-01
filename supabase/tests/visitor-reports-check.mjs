// Checks a message reported without an account (20270131000000_visitor_reports.sql) on an in-memory Postgres: what the server may send, the
// counts, who reads what, and every direct way in as a visitor, a stranger, a new game's starter and an appointed mod.
// Usage: node supabase/tests/visitor-reports-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270131000000_visitor_reports.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1).rows?.[0]; } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, S, G, V, F, X] = [1, 2, 3, 4, 5, 6, 7].map(id);
const q = async (text, v) => (await db.query(text, v)).rows;
const role = (r, who, text, v) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${r}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text, v)).rows;
});
const as = (who, text) => role(who ? 'authenticated' : 'anon', who, text);
const refused = async (who, text, m, why = /permission denied|row-level security/) => { const r = await as(who, text).catch((e) => e.message); is(typeof r === 'string' && why.test(r), m, r); };
const device = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const send = (m, o = {}) => role('service_role', null, 'select public.send_visitor_report($1, $2, $3, $4, $5, $6, $7)',
  [m, o.reason === undefined ? 'rude' : o.reason, o.note ?? null, o.email ?? null, o.device === undefined ? device(1) : o.device, o.address ?? null, o.checked ?? true]).then(() => 'sent', (e) => e.message);

// A writes. B is a villager. S starts a game, G is appointed there. V is an ArchMod, F the Admin. X is a stranger who started another game.
await db.exec(`insert into auth.users (id) values ${[A, B, S, G, V, F, X].map((x) => `('${x}')`)}; update public.profiles set is_founder = true where id = '${F}'; insert into public.moderators (profile_id, game_id) values ('${V}', null);`);
const HADES = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
await as(X, `select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01', 'Metroidvania', 'fantasy') as id`);
await as(V, `select public.appoint_moderator('${G}', '${HADES}')`);
let n = 0;
const say = async (who = A) => { await q("update public.chat_messages set created_at = now() - interval '2 hours' where created_at > now() - interval '1 hour'"); return (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${HADES}', '${who}', 'Words ${++n}') returning id`))[0].id; };
const flags = (m) => q('select id, reason, note, reporter_id, game_id, status from public.flags where message_id = $1 order by id', [m]);
const room = (who) => as(who, 'select * from public.staff_reports()');
const told = async (f) => (await q(`select profile_id from public.inbox where type = 'report_new' and payload ->> 'flag' = '${f}'`)).map((r) => r.profile_id).sort().join();
const fresh = () => q("delete from public.write_log where kind like 'visitor_report%'");

console.log('Running it');
const early = await say(); await as(B, `insert into public.flags (message_id, reason, reporter_id) values (${early}, 'spam', '${B}')`);
const state = async () => JSON.stringify([await q('select * from public.flags order by id'), await q('select * from public.inbox order by id'), await q('select * from public.chat_messages order by id')]);
const was = await state();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await state() === was, 'it changes no report, notice or message');
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('A visitor reports a message');
const m = await say();
is(await send(m, { note: ' He is mean ', email: 'jo@example.com', address: '203.0.113.9' }) === 'sent', 'it is sent');
const [f] = await flags(m);
is(f && f.reporter_id === null && f.note === 'He is mean' && f.game_id === HADES && f.status === 'open', 'one open report, in its game, with nobody\'s name', f);
is(await told(f.id) === [G, V, F].sort().join(), "the appointed mod, the ArchMod and the Admin are told", await told(f.id));
is((await q(`select 1 from public.inbox where type = 'report_sent' and payload ->> 'flag' = '${f.id}'`)).length === 0, 'nobody gets a thank-you meant for a villager');
is(await send(m, { note: 'Again' }) === 'sent' && (await flags(m)).length === 1, 'the same device again: still one report');
is(await send(m, { device: device(2), reason: 'spam' }) === 'sent' && (await flags(m)).length === 2, 'another device: another report');
for (const [who, name, mail] of [[V, 'the ArchMod', 'jo@example.com'], [F, 'the Admin', 'jo@example.com'], [G, 'the appointed mod', null]]) {
  const r = (await room(who)).find((x) => x.id === f.id);
  is(r?.visitor === true && r.contact_email === mail && r.note === 'He is mean' && r.reporter_name === null && /^Words/.test(r.body), `${name} reads it${mail ? ', email included' : ', without the email'}`, r);
}
is((await room(V)).find((x) => x.message_id === early)?.visitor === false, "a villager's report isn't a visitor's");
await as(G, `select public.handle_report(${f.id}, true, 'Mean')`);
is((await flags(m)).every((x) => x.status === 'resolved') && (await q(`select removed_at from public.chat_messages where id = ${m}`))[0].removed_at, 'closing it hides the message and closes both');
is(/isn't here/.test(await send(m, { device: device(3) })), 'a hidden message can\'t be reported');

console.log('Private details');
const p = await say(); await send(p, { reason: 'private', device: device(4) });
const [pf] = await flags(p);
is((await q(`select held_at, removed_at from public.chat_messages where id = ${p}`)).every((r) => !r.held_at && !r.removed_at), "a stranger's word hides nothing");
is(await told(pf.id) === [V, F].sort().join() && (await room(V))[0].id === pf.id && !(await room(G)).some((r) => r.id === pf.id), 'it comes first, for the ArchMod and the Admin only');
await as(B, `insert into public.flags (message_id, reason, reporter_id) values (${p}, 'private', '${B}')`);
is((await q(`select held_at from public.chat_messages where id = ${p}`))[0].held_at !== null, 'a villager who reports it then still hides it, as before');
is(/isn't here/.test(await send(p, { device: device(5) })), 'one that waits can\'t be reported, nor told apart from one that is gone');

console.log('What it refuses');
const o = await say();
for (const [o2, why, name] of [[{ device: null }, /Reload/, 'no device'], [{ reason: null }, /Pick what/, 'no reason'], [{ reason: 'child' }, /Pick what/, 'a reason the form hasn\'t got'], [{ note: 'x'.repeat(501) }, /500/, 'too many words'], [{ email: 'jo' }, /email/, 'an email that isn\'t one']])
  is(why.test(await send(o, { ...o2 })), name);
is(/isn't here/.test(await send(999999)) && /isn't here/.test(await send(null)), 'a message that isn\'t there');
const sys = (await q("select id from public.chat_messages where kind = 'system' limit 1"))[0]; if (sys) is(/isn't here/.test(await send(sys.id)), "one of the Workshop's own lines");
is((await flags(o)).length === 0, '...and nothing was kept');

console.log('The counts');
await fresh(); let last = '';
for (let i = 0; i < 6; i++) last = await send(await say(), { device: device(10) });
is(/without an account/.test(last), 'a 6th in a day from one device is refused', last);
await fresh(); for (let i = 0; i < 21; i++) last = await send(o, { device: device(100 + i), address: `2001:db8:1:1::${i + 1}` });
is(/without an account/.test(last), 'a 21st from one address is refused, whatever its last half', last);
await fresh(); await q(`insert into public.write_log (who, kind) select '00000000-0000-0000-0000-000000000000', 'visitor_reports_unchecked' from generate_series(1, 50)`);
is(/A lot of reports/.test(await send(o, { device: device(200), checked: false })) && await send(o, { device: device(200) }) === 'sent', '50 unchecked ones use up nothing of the checked ones\'');
await q(`insert into public.write_log (who, kind) select '00000000-0000-0000-0000-000000000000', 'visitor_reports' from generate_series(1, 199)`);
is(/A lot of reports/.test(await send(o, { device: device(201) })), '200 checked ones a day');
is(!JSON.stringify(await q('select * from public.visitor_reports')).includes(device(200)) && !JSON.stringify(await q('select * from public.write_log')).includes('203.0.113'), 'no device number or address is kept as it is');

console.log('Direct ways in');
const any = (await q('select id from public.flags where reporter_id is null limit 1'))[0].id;
for (const [who, name] of [[null, 'a visitor'], [X, "another game's starter"], [S, "the game's starter"], [G, 'the appointed mod'], [V, 'the ArchMod'], [B, 'a villager']]) {
  await refused(who, `select public.send_visitor_report(${o}, 'rude', null, null, '${device(1)}', null, true)`, `${name} can't call it`);
  await refused(who, `insert into public.flags (message_id, reason, reporter_id) values (${o}, 'rude', null)`, '...nor write one without a name');
  await refused(who, 'select * from public.visitor_reports', '...nor read what visitors left');
  await refused(who, `insert into public.visitor_reports (flag_id, device) values (${any}, '${device(1)}')`, '...nor write there');
  await refused(who, 'update public.visitor_reports set email = null', '...nor change it'); await refused(who, 'delete from public.visitor_reports', '...nor clear it');
}
for (const who of [null, X, B]) is(!(await as(who, `select id from public.flags where id = ${any}`).catch(() => [])).length, 'a report without a name is nobody else\'s to read');
await refused(B, `insert into public.flags (message_id, reason, reporter_id) values (${o}, 'rude', '${A}')`, "a villager can't sign for another");
is(await q("insert into public.flags (profile_id, reason) values ($1, 'rude')", [A]).then(() => false, (e) => /flags_visitor_message/.test(e.message)), 'a report without a name is about a message only');
await db.close();
