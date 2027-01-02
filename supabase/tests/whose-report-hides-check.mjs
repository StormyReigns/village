// Checks whose report sets a message aside (20270202000000_whose_report_hides.sql) on an in-memory Postgres: a visitor, a brand-new
// account, one that's only old, a game's starter, one whose change staff let in, and trusted ones.
// Usage: node supabase/tests/whose-report-hides-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270202000000_whose_report_hides.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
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
// A writes. NEW joined now, OLD long ago. B builds. T will be trusted. S starts a game, G is chosen there. V is an ArchMod, F the Admin.
const [A, NEW, OLD, B, T, S, G, V, F] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
const attempt = (who, text) => as(who, text).catch((e) => e.message);
const refused = async (who, text, m, why = /permission denied|row-level security/) => { const r = await attempt(who, text); is(typeof r === 'string' && why.test(r), m, r); };

await db.exec(`insert into auth.users (id) values ${[A, NEW, OLD, B, T, S, G, V, F].map((x) => `('${x}')`)};
  update public.profiles set is_founder = true where id = '${F}'; insert into public.moderators (profile_id, game_id) values ('${V}', null);
  update public.profiles set created_at = now() - interval '400 days' where id in ('${OLD}', '${B}', '${T}', '${S}');`);
const start = async (who, name) => (await as(who, `select public.start_game('${name}', '${name}', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
const HADES = await start(S, 'Hades'), OTHER = await start(OLD, 'Spire');
await as(V, `select public.appoint_moderator('${G}', '${HADES}')`);

let n = 0;
const fresh = async () => { await q("update public.chat_messages set created_at = now() - interval '2 hours' where created_at > now() - interval '1 hour'"); await q("update public.flags set created_at = now() - interval '2 hours'"); };
const say = async (game = HADES, who = A) => { await fresh(); return (await as(who, game ? `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', 'Words ${++n}') returning id`
  : `insert into public.chat_messages (scope, author_id, body) values ('site', '${who}', 'Words ${++n}') returning id`))[0].id; };
const flag = async (m, who, reason = 'private') => { await as(who, `insert into public.flags (message_id, reason, note, reporter_id) values (${m}, '${reason}', 'Please look', '${who}')`); return (await q(`select id from public.flags where message_id = ${m} and reporter_id = '${who}'`))[0].id; };
const held = async (m) => Boolean((await q(`select held_at from public.chat_messages where id = ${m}`))[0].held_at);
const reads = async (who, m) => (await as(who, `select id from public.chat_messages where id = ${m}`)).length === 1;
const told = async (f) => (await q(`select profile_id, payload from public.inbox where type = 'report_new' and payload ->> 'flag' = '${f}'`));
const author = async (m) => (await q(`select 1 from public.inbox where profile_id = '${A}' and type = 'message_held' and payload ->> 'message' = '${m}'`)).length;
const quota = async (who) => (await q(`select count(*)::int as n from public.write_log where who = '${who}' and kind = 'report_hold'`))[0].n;

console.log('Running it');
const before = await say(), waits = await say(); await flag(before, V, 'threat'); await flag(waits, NEW);
is(await held(waits), 'before it, any report for these reasons set a message aside');
const everything = async () => JSON.stringify([await q('select * from public.flags order by id'), await q('select * from public.chat_messages order by id'), await q('select * from public.inbox order by id'), await q('select * from public.write_log order by at')]);
const was = await everything();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await everything() === was && await held(waits), 'it changes no report, message or notice, and what waited still waits');
for (const f of files.filter((f) => f > mine)) await run(f);

/** The report comes in as ever: whoever runs the village is told, urgent, and reads it first. Then whether the message waits. */
const expectReport = async (who, name, waiting, game = HADES, reasons = ['child', 'private']) => {
  for (const reason of reasons) {
    await q(`delete from public.write_log where kind = 'report_hold'`);
    const m = await say(game), ordinary = await flag(await say(game), B, 'spam'), f = await flag(m, who, reason), t = await told(f);
    is(t.length === 2 && t.every((x) => [V, F].includes(x.profile_id) && x.payload.urgent === true), `${name}, ${reason}: the ArchMod and the Admin are told at once, as urgent`, t);
    const room = await as(V, 'select * from public.staff_reports()'), at = room.findIndex((r) => r.id === f);
    is(at >= 0 && room[at].urgent && room[at].held === waiting && room[at].note === 'Please look' && at < room.findIndex((r) => r.id === ordinary), '...it stands above the everyday ones in the Staff room', room[at]);
    is(await held(m) === waiting && await reads(null, m) === !waiting && await reads(A, m) === !waiting, `...and the message ${waiting ? 'waits' : 'stays'}`);
    is(await author(m) === (waiting ? 1 : 0), waiting ? '...its author hears that' : '...its author hears nothing');
    is(await quota(who) === (waiting ? 1 : 0), waiting ? '...one of their 5 a day' : "...and it isn't counted among their 5 a day");
    await as(V, `select public.handle_report(${f})`); is(await reads(null, m) && !(await held(m)), '...staff close it, and the message is there');
  }
};

console.log('Who sets nothing aside');
{ const m = await say(); await refused(null, `insert into public.flags (message_id, reason) values (${m}, 'child')`, 'a visitor writes no report by hand');
  await refused(null, `insert into public.flags (message_id, reason, reporter_id) values (${m}, 'child', '${B}')`, "...nor in somebody's name");
  await refused(NEW, `insert into public.flags (message_id, reason, reporter_id) values (${m}, 'child', '${B}')`, "a new account sends none in somebody's name");
  await refused(NEW, `insert into public.flags (message_id, reason) values (${m}, 'child')`, '...nor without one'); is(!(await held(m)), '...and the message stays'); }
await expectReport(NEW, 'a brand-new account', false);
await expectReport(OLD, 'an old account nobody knows, who started a game', false);
await expectReport(S, "the game's own starter, not chosen as its moderator", false);
await expectReport(NEW, 'a brand-new account in the site forum', false, null);
for (const g of [HADES, OTHER]) { await q(`insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('${g}', 'zz', 'Zz', 'Zz', 'Users', 9)`); await q(`insert into public.game_blocks (game_id, block_key, page_key, title, type) values ('${g}', 'units', 'zz', 'Units', 'characters') on conflict do nothing`); }
{ const m = await say(); for (const who of [NEW, OLD, S, T]) await flag(m, who, 'child'); is(!(await held(m)) && await reads(null, m), 'four of them together set nothing aside either'); await flag(m, B, 'child'); is(!(await held(m)), '...nor does someone whose changes are all still waiting'); }

console.log('A change that counts');
const draft = async (who, game, by) => {
  const d = (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status) values ('${game}', 'units', 'fact', 'Change ${++n}', '{"name":"Change ${n}"}', '${who}', 'open') returning id`))[0].id;
  await as(by, `select public.ship_draft('${d}')`); is((await q(`select status from public.drafts where id = '${d}'`))[0].status === 'stable', 'a change goes in');
};
await draft(B, OTHER, OLD);
await expectReport(B, "one whose change only a game's starter let in", false, HADES, ['private']);
await draft(B, HADES, G);
await expectReport(B, 'one whose change a chosen moderator let in', true);
await expectReport(B, '...in another game', true, OTHER, ['private']);
await expectReport(B, '...in the site forum', true, null, ['private']);
await expectReport(G, "the game's chosen moderator", true, HADES, ['child']);
await expectReport(F, 'the Admin', true, HADES, ['child']);

console.log('Trusted');
for (const [who, name] of [[null, 'a visitor'], [NEW, 'a new account'], [T, 'the villager themselves'], [S, "a game's starter"]]) {
  await refused(who, `select public.give_level('${T}', '${HADES}')`, `${name} can't give it`, /permission denied|Only|Someone else/);
  await refused(who, `insert into public.level_marks (profile_id) values ('${who ?? T}')`, '...nor write it'); await refused(who, `insert into public.counted_changes (draft_id, author_id, game_id, counted_at) values (gen_random_uuid(), '${who ?? T}', '${HADES}', now())`, '...nor write a change that counts');
}
await expectReport(T, 'not yet trusted', false, HADES, ['private']);
await as(G, `select public.give_level('${T}', '${HADES}')`);
await expectReport(T, 'trusted in this game', true);
await expectReport(T, '...in another game', false, OTHER, ['private']);
await expectReport(T, '...in the site forum', false, null, ['private']);
await as(G, `select public.take_level('${T}', '${HADES}', 'Enough')`);
await expectReport(T, 'no longer trusted', false, HADES, ['private']);
await as(V, `select public.give_level('${NEW}', null)`);
await expectReport(NEW, 'a new account an ArchMod trusts everywhere', true, OTHER, ['private']);
await expectReport(NEW, '...in the site forum too', true, null, ['private']);

console.log('Together, and as before');
{ await q("delete from public.write_log where kind = 'report_hold'"); const m = await say(), a = await flag(m, OLD, 'child'); is(!(await held(m)), 'an unknown one reports first, and the message stays'); const b = await flag(m, B, 'child'); is(await held(m), "...then one we know, and it waits");
  await as(V, `select public.handle_report(${b})`); is((await q(`select status from public.flags where id = ${a}`))[0].status === 'resolved' && await reads(null, m), '...and closing one closes both'); }
{ const m = await say(); await q(`insert into public.mutes (profile_id, game_id, until, reason, muted_by) values ('${B}', null, null, 'Spamming', '${V}')`); await flag(m, B, 'child'); is(!(await held(m)), "one we know who is muted now sets nothing aside"); await q(`delete from public.mutes where profile_id = '${B}'`); }
for (const [who, name] of [[V, 'an ArchMod'], [G, "the game's moderator"]]) { const m = await say(HADES, who); await flag(m, B, 'child'); is(!(await held(m)), `a message of ${name} stays, whoever reports it`); }
{ await q("delete from public.write_log where kind = 'report_hold'"); const got = []; for (let i = 0; i < 6; i++) { const m = await say(); await flag(m, B, 'child'); got.push(await held(m)); } is(got.join() === 'true,true,true,true,true,false', '5 a day at most', got); }
for (const why of ['threat', 'self_harm', 'spam']) { const m = await say(); await flag(m, B, why); is(!(await held(m)), `${why}: never sets a message aside`); }

console.log('The inner part');
for (const who of [null, NEW, B, G]) await refused(who, 'select public.hold_reported(f) from public.flags f', `${who ? 'a villager' : 'a visitor'} can't call it`);
for (const who of [NEW, B]) { const m = await say(); await refused(who, `update public.chat_messages set held_at = now() where id = ${m}`, "nobody sets a message aside by hand"); await attempt(who, `update public.chat_messages set removed_at = now() where id = ${m}`); is(await reads(null, m), '...or hides it'); }

console.log(process.exitCode ? '\nSomething failed.' : '\nAll good.');
