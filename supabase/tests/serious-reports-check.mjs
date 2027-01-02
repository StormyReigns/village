// Checks serious reports, reports about a person and a name reset (20270128000000_serious_reports.sql) on an in-memory Postgres: every
// direct read and write, and every function that touches one, as a visitor, a stranger, a new game's starter, an appointed mod, an ArchMod
// and the Admin.
// Usage: node supabase/tests/serious-reports-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270128000000_serious_reports.sql';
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
const [A, B, S, G, V, F, X] = [1, 2, 3, 4, 5, 6, 7].map(id), NAME = { [A]: 'A', [B]: 'B', [S]: 'S', [G]: 'G', [V]: 'V', [F]: 'F', [X]: 'X' };
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
const attempt = (who, text) => as(who, text).catch((e) => e.message);
const refused = async (who, text, m, why = /permission denied|row-level security/) => { const r = await attempt(who, text); is(typeof r === 'string' && why.test(r), m, r); };

// A writes, B reports. S starts a game. G is appointed there. V is an ArchMod, F the Admin. X is a stranger who started another game.
await db.exec(`insert into auth.users (id) values ${[A, B, S, G, V, F, X].map((x) => `('${x}')`)}; update public.profiles set is_founder = true where id = '${F}'; insert into public.moderators (profile_id, game_id) values ('${V}', null);`);
const HADES = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
const OTHER = (await as(X, `select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01', 'Metroidvania', 'fantasy') as id`))[0].id;
await as(V, `select public.appoint_moderator('${G}', '${HADES}')`);
let n = 0;
const say = async (who, game = HADES) => { await q("update public.chat_messages set created_at = now() - interval '2 hours' where created_at > now() - interval '1 hour'"); return (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', 'Words ${++n}') returning id`))[0].id; };
const flag = async (col, val, who = B, reason = 'rude') => { await as(who, `insert into public.flags (${col}, reason, note, reporter_id) values ('${val}', '${reason}', 'Please look', '${who}')`); return (await q(`select id from public.flags where ${col} = '${val}' and reporter_id = '${who}'`))[0].id; };
const row = async (f) => (await q(`select status, handled_by, reporter_id, note from public.flags where id = ${f}`))[0];
const notices = async (f, unread) => (await q(`select profile_id from public.inbox where type = 'report_new' and payload ->> 'flag' = '${f}'${unread ? ' and read_at is null' : ''}`)).map((r) => NAME[r.profile_id]).sort().join('');

const inbox = async (who, type) => (await q(`select payload from public.inbox where profile_id = '${who}' and type = '${type}' order by id`)).map((r) => r.payload);
const msg = async (m) => (await q(`select removed_at, removed_by, held_at, body from public.chat_messages where id = ${m}`))[0];
const reads = async (who, m) => (await as(who, `select id from public.chat_messages where id = ${m}`)).length === 1;
const room = async (who) => as(who, 'select * from public.staff_reports()');
const SERIOUS = ['threat', 'self_harm', 'child', 'private'];
const state = async () => JSON.stringify([await q('select id, status, reason, note, reporter_id, game_id from public.flags order by id'), await q('select * from public.inbox order by id'), await q('select id, body, removed_at, removed_by from public.chat_messages order by id'), await q('select * from public.profiles order by id'), await q("select to_jsonb(l) - 'serious' as l from public.mod_log l order by id")]);

console.log('Running it');
const early = await flag('message_id', await say(A));
const was = await state();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await state() === was, 'it changes no report, notice, message, villager or log line');
for (const f of files.filter((f) => f > mine)) await run(f);
// Everyone who reports here is trusted, so their reports set messages aside. Whose do and don't: whose-report-hides-check.mjs.
await q(`insert into public.level_marks (profile_id) values ${[B, S, X].map((x) => `('${x}')`)}`);

console.log('An ordinary report is as before');
{ const m = await say(A), f = await flag('message_id', m, B, 'spam');
  is(await notices(f) === 'FGV' && await reads(null, m), 'the appointed mod, the ArchMod and the Admin are told, and the message stays', await notices(f));
  is((await as(G, `select note from public.flags where id = ${f}`))[0]?.note === 'Please look', 'the appointed mod reads it');
  const r = (await room(G)).find((r) => r.id === f); is(r?.can_act && !r.urgent && !r.held && r.body && r.profile_id === null, '...in the Staff room too', r);
  is((await as(S, `select * from public.reported_here('${HADES}')`)).some((r) => r.message_id === m), "the game's starter sees what was reported");
  await as(G, `select public.handle_report(${f}, true, 'Advert')`); is((await row(f)).status === 'resolved' && (await msg(m)).removed_by === G && !(await msg(m)).held_at, 'and closes it, hiding the message'); }
await refused(B, `insert into public.flags (message_id, reason, reporter_id) values (${await say(A)}, 'angry', '${B}')`, 'a made-up reason is refused', /flags_reason_check/);

console.log('The four serious reasons');
const open = {};
for (const why of SERIOUS) {
  const m = await say(A), f = await flag('message_id', m, B, why), holds = why === 'child' || why === 'private'; open[why] = { m, f };
  is(await notices(f) === 'FV', `${why}: the ArchMod and the Admin are told, no game's mod`, await notices(f));
  const n = (await inbox(V, 'report_new')).find((p) => p.flag === f); is(n?.urgent === true && n.title === 'An urgent report', '...and the notice says it is urgent', n);
  for (const [who, name] of [[null, 'a visitor'], [X, "another game's starter"], [A, 'its author'], [S, "the game's starter"], [G, 'the appointed mod']]) {
    const t = await attempt(who, `select id from public.flags where id = ${f}`); is(!t.length || typeof t === 'string', `...${name} reads no row`, t);
    for (const c of ['note', 'reporter_id', 'reason']) { const r = await attempt(who, `select ${c} from public.flags where id = ${f}`); if (typeof r !== 'string' && r.length) is(false, `...${name} reads ${c}`, r); }
    await attempt(who, `update public.flags set status = 'dismissed', handled_by = '${who ?? B}' where id = ${f}`); await attempt(who, `delete from public.flags where id = ${f}`);
    await refused(who, `select public.handle_report(${f})`, '...nor closes it', /yours to handle|permission denied/);
    await refused(who, `select public.handle_report(${f}, true)`, '...nor hides by it', /yours to handle|permission denied/);
  }
  is((await row(f)).status === 'open' && await notices(f, true) === 'FV', '...and after all that it is open and unread', await row(f));
  is(!(await room(G)).some((r) => r.id === f) && !(await as(G, 'select * from public.staff_feed(null, 200)')).some((r) => r.ref_id === f), '...the appointed mod finds it neither in the Staff room nor the feed');
  is(!(await as(S, `select * from public.reported_here('${HADES}')`)).some((r) => r.message_id === m), "...nor the starter in their game's list");
  const r = (await room(V)).find((r) => r.id === f); is(r?.urgent && r.can_act && r.note === 'Please look' && r.reporter_id === B && /^Words/.test(r.body) && r.held === holds, '...the ArchMod reads all of it, marked urgent', r);
  is((await as(V, 'select * from public.staff_feed(null, 200)')).some((r) => r.ref_id === f && r.who === B), '...also in the feed');
  const sent = (await inbox(B, 'report_sent')).find((p) => p.flag === f); is(sent && !/Something else/.test(sent.body), '...the reporter reads the reason they picked', sent?.body);
  is((await as(B, `select id from public.flags where id = ${f}`)).length === 1, '...and their own report');
  is(Boolean((await msg(m)).held_at) === holds, holds ? '...the message waits' : '...the message stays', await msg(m));
}
{ const r = await room(V), first = r.findIndex((x) => !x.urgent); is(first > 0 && r.slice(first).every((x) => !x.urgent), 'urgent ones come first, whatever their age', r.map((x) => x.reason));
  const c = async (who) => (await as(who, 'select public.staff_stats() as s'))[0].s.games.find((g) => g.id === HADES).flags; is(await c(V) - await c(G) === 4, 'the counts leave them out for the appointed mod', [await c(V), await c(G)]); }
{ const mine = await say(V), f = await flag('message_id', mine, B, 'child'); is(await notices(f) === 'F' && !(await room(V)).some((r) => r.id === f), 'one about an ArchMod is for the Admin, and the ArchMod finds nothing', await notices(f));
  await refused(V, `select public.handle_report(${f})`, '...nor closes it', /yours to handle/); is(!(await msg(mine)).held_at, '...and their message stays'); }

console.log('A message that waits');
const { m: held, f: why } = open.private, words = (await msg(held)).body;
for (const [who, name] of [[null, 'a visitor'], [X, 'a stranger'], [B, 'the reporter'], [A, 'its author'], [S, "the game's starter"], [G, 'the appointed mod']]) {
  is(!(await reads(who, held)), `${name} doesn't read it`);
  const g = await attempt(who, `select * from public.chat_thread_rows('game', '${HADES}', null)`); is(typeof g === 'string' || !g.some((r) => r.id === held), '...nor in its chat');
  await attempt(who, `update public.chat_messages set removed_at = null, removed_by = null where id = ${held}`); await attempt(who, `update public.chat_messages set spoiler = true where id = ${held}`);
  await refused(who, `update public.chat_messages set held_at = null where id = ${held}`, '...nor ends the wait'); await attempt(who, `delete from public.chat_messages where id = ${held}`);
}
for (const who of [V, F]) is(await reads(who, held), `${NAME[who]} does`);
// Search runs as its owner, past the reading rules: nobody finds it there, not even who may read it.
for (const who of [null, X, B, A, S, G, V, F]) {
  const r = await attempt(who, `select id from public.search_chats('words', '${HADES}', '${HADES}')`); is(Array.isArray(r) && r.length > 0 && !r.some((x) => Number(x.id) === Number(held)), `${NAME[who] ?? 'a visitor'} doesn't find it by searching, though others with the word are found`, r);
}
is((await msg(held)).held_at && (await msg(held)).body === words, 'after all that it still waits, whole');
await refused(A, `select public.edit_message(${held}, 'Other')`, 'its author changes nothing in it', /isn't here/); await refused(A, `select public.remove_message(${held})`, '...nor takes it away', /isn't here/);
await refused(V, `update public.chat_messages set removed_at = null where id = ${held}`, 'an ArchMod brings it back by its report, not by hand', /Close its report/);
{ const l = (await inbox(A, 'message_held')).filter((p) => p.message === held); is(l.length === 1 && !/private|child|report/i.test(l[0].title + l[0].body) && !JSON.stringify(l).includes(B), 'its author hears only that it is being looked at', l); }
{ const s = await flag('message_id', held, X, 'spam'); const r = (await room(G)).find((r) => r.id === s); is(r && !r.body && !r.held, "an ordinary report on it gives the appointed mod no words", r);
  await as(G, `select public.handle_report(${s}, true)`); is((await row(s)).status === 'resolved' && (await row(why)).status === 'open' && (await msg(held)).held_at, '...closing it leaves the serious one open and the message waiting'); }
{ const r = await attempt(A, `insert into public.chat_messages (game_id, author_id, body, held_at) values ('${HADES}', '${A}', 'Hello', now()) returning id`); is(typeof r !== 'string' && !(await msg(r[0].id)).held_at, 'nobody posts a message that already waits', r); }

console.log('Deciding');
await as(V, `select public.handle_report(${why}, false, 'Fine')`);
is(await reads(null, held) && !(await msg(held)).held_at && !(await msg(held)).removed_at && (await msg(held)).body === words, 'closing it without hiding brings it back as it was', await msg(held));
{ const l = (await inbox(A, 'message_held')).filter((p) => p.message === held); is(l.length === 1 && l[0].back && l[0].title === 'Your message is back', '...and its author hears that', l); }
{ const f = await flag('message_id', held, S, 'private'); is(await reads(null, held) && await notices(f) === 'FV', 'a second report after that is as urgent, and the message stays until staff read it'); }
await as(F, `select public.handle_report(${open.child.f}, true, 'Not here')`);
is((await msg(open.child.m)).removed_by === F && !(await msg(open.child.m)).held_at && !(await reads(null, open.child.m)), 'hiding it keeps it hidden, by who decided');
is((await inbox(A, 'message_held')).find((p) => p.message === open.child.m)?.title === 'Your message stays hidden', '...and its author hears that');
is(await reads(S, open.child.m), "...and the game's moderators read it like any hidden message");
{ const log = async (who) => as(who, 'select * from public.staff_log(null, 200)'), v = await log(V), g = await log(G);
  is(v.some((l) => l.action === 'report_handled' && l.message_id === held && l.reason === 'Fine' && l.subject === 'private'), 'the log has who closed it, and why', v.filter((l) => l.message_id === held));
  is(!g.some((l) => ['private', 'child'].includes(l.subject)), '...for whoever runs the village only');
  is(v.filter((l) => l.action === 'message_hidden' && l.message_id === open.child.m && l.actor === F).length === 1 && !v.some((l) => /^message_/.test(l.action) && l.message_id === held), '...one line for a message hidden, none for the waiting');
  is(!v.some((l) => l.actor === B), '...and the reporter is never in it'); }
{ const m = await say(A), f = await flag('message_id', m, B, 'child'); await as(V, `update public.flags set status = 'dismissed', handled_by = '${V}', handled_at = now() where id = ${f}`); is(await reads(null, m), 'closing it in the table brings it back too'); }
{ const m = await say(A), f = await flag('message_id', m, B, 'child'), g = await flag('message_id', m, X, 'private'); await as(V, `update public.flags set status = 'dismissed', handled_by = '${V}' where id = ${f}`);
  is(!(await reads(null, m)), 'while another one is open it waits'); await as(V, `select public.handle_report(${g})`); is(await reads(null, m), '...and then it is back'); }
{ const m = await say(A), f = await flag('message_id', m, X, 'child'); await as(V, `update public.chat_messages set removed_at = now(), removed_by = '${V}' where id = ${m}`); await as(V, `update public.flags set status = 'resolved', handled_by = '${V}' where id = ${f}`);
  is((await msg(m)).removed_by === V && !(await msg(m)).held_at && !(await reads(null, m)), 'an ArchMod removing it in its chat has decided: it stays hidden', await msg(m));
  is((await inbox(A, 'message_held')).find((p) => p.message === m)?.title === 'Your message stays hidden', '...and its author hears that'); }
{ const m = await say(A); await as(S, `update public.chat_messages set removed_at = now() where id = ${m}`); const f = await flag('message_id', m, B, 'private');
  is(!(await reads(S, m)) && !(await inbox(A, 'message_held')).some((p) => p.message === m), 'one a moderator had hidden waits quietly'); await as(V, `select public.handle_report(${f})`);
  is((await msg(m)).removed_by === S && !(await msg(m)).held_at && await reads(S, m), '...and is then as they left it', await msg(m)); }
{ const t = (await q("select id from public.chat_topics where scope = 'game' limit 1"))[0]?.id ?? (await q('select id from public.chat_topics limit 1'))[0].id;
  const p = (await as(A, `insert into public.chat_messages (scope, author_id, body, topic_id) select scope, '${A}', 'A post', id from public.chat_topics where scope = 'talk' limit 1 returning id`))[0].id; await as(V, `select public.pin_post(${p})`);
  const pinned = async () => (await q(`select 1 from public.pinned_posts where message_id = ${p} and unpinned_at is null`)).length === 1;
  const f = await flag('message_id', p, X, 'private'); is(await pinned() && !(await reads(null, p)), 'a pinned post keeps its pin while it waits'); await as(V, `select public.handle_report(${f}, true)`); is(!(await pinned()), '...and loses it when hidden for good'); }
{ const m = await say(A), f = await flag('message_id', m, X, 'private'); await q(`delete from public.flags where id = ${f}`); is(!(await msg(m)).held_at && (await msg(m)).removed_at, 'if the report itself is gone, the message is a hidden one like any other', await msg(m));
  await as(V, `update public.chat_messages set removed_at = null where id = ${m}`); is(await reads(null, m), '...which an ArchMod can bring back'); }
{ await q("delete from public.write_log where kind = 'report_hold'"); const got = []; for (let i = 0; i < 6; i++) { const m = await say(A); await q("update public.flags set created_at = now() - interval '2 hours'"); const f = await flag('message_id', m, B, 'child'); got.push(Boolean((await msg(m)).held_at)); if (i === 5) is(await notices(f) === 'FV', 'the sixth in a day is as urgent'); } is(got.join() === 'true,true,true,true,true,false', '...but five messages a day at most wait for one reporter', got); }

console.log('What the second look asked for');
const fresh = async () => { await q("delete from public.write_log where kind = 'report_hold'"); await q("update public.flags set created_at = now() - interval '2 hours'"); };
await fresh();
await q(`insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('${HADES}', 'zz', 'Zz', 'Zz', 'Users', 9)`);
await q(`insert into public.game_blocks (game_id, block_key, page_key, title, type) values ('${HADES}', 'sheets', 'zz', 'Sheets', 'guide')`);
// 1. The log keeps a serious report's line to the ArchMods and the Admin, also once the thing and its report are gone.
for (const how of ['handle', 'hide', 'dismiss']) for (const why of SERIOUS) {
  const sh = (await q(`insert into public.player_sheets (id, profile_id, game_id, block_key, title, sheet, shared) values (gen_random_uuid(), '${A}', '${HADES}', 'sheets', 'A sheet ${how} ${why}', '{}', true) returning id`))[0].id;
  const f = await flag('sheet_id', sh, B, why), words = `Secret ${how} ${why}`;
  if (how === 'dismiss') await as(V, `update public.flags set status = 'dismissed', handled_by = '${V}' where id = ${f}`); else await as(V, `select public.handle_report(${f}, ${how === 'hide'}, '${words}')`);
  await as(A, `delete from public.player_sheets where id = '${sh}'`);
  const gone = !(await q(`select 1 from public.flags where id = ${f}`)).length, ids = (await q(`select id from public.mod_log where flag_id = ${f}`)).map((l) => l.id), lines = async (who) => { const r = await attempt(who, 'select * from public.staff_log(null, 200)'); return typeof r === 'string' ? [] : r.filter((l) => ids.includes(l.id) || l.reason === words); };
  const want = how === 'hide' ? 2 : 1;
  is(gone && (await lines(V)).length === want && !(await lines(G)).length && !(await lines(S)).length, `${why}, ${how}: with the sheet and its report gone, only the ArchMod reads the log's line`, [gone, await lines(V), await lines(G)]);
}
{ const g = (await as(G, 'select * from public.staff_log(null, 200)')); is(g.some((l) => l.action === 'report_handled' && l.subject === 'spam') && !g.some((l) => SERIOUS.includes(l.subject)), 'the appointed mod still reads the lines about everyday reports'); }
// 2. Who reports, and who wrote it.
{ await fresh();
  for (const [what, game, until, lifted, holds] of [['muted in this game', HADES, "now() + interval '1 day'", 'null', false], ['muted in another game', OTHER, "now() + interval '1 day'", 'null', false], ['muted everywhere, until someone lifts it', null, 'null', 'null', false],
    ['a mute that ran out', HADES, "now() - interval '1 minute'", 'null', true], ['a mute that was lifted', null, 'null', 'now()', true]]) {
    await q(`insert into public.mutes (profile_id, game_id, until, reason, muted_by, lifted_at) values ('${B}', ${game ? `'${game}'` : 'null'}, ${until}, 'Spamming', '${V}', ${lifted})`);
    const m = await say(A), f = await flag('message_id', m, B, 'private'), r = (await room(V)).find((x) => x.id === f);
    is(Boolean((await msg(m)).held_at) === holds && r?.urgent && await notices(f) === 'FV', `${what}: the report arrives urgent, and the message ${holds ? 'waits' : 'stays'}`, await msg(m)); await q(`delete from public.mutes where profile_id = '${B}'`); await fresh();
  }
  for (const [who, name] of [[G, 'the appointed mod'], [S, "the game's starter"]]) { const m = await say(who), f = await flag('message_id', m, B, 'child'); is(!(await msg(m)).held_at && await reads(null, m) && await notices(f) === 'FV', `a message of ${name} in their game stays, and the report arrives urgent`);
    const o = await say(who, OTHER); await flag('message_id', o, B, 'child'); is(Boolean((await msg(o)).held_at), '...and waits in a game that is not theirs'); } }
// 3. Words staff brought back, changed since.
{ await fresh(); const m = await say(A), one = await flag('message_id', m, B, 'private'); await as(V, `select public.handle_report(${one})`); await flag('message_id', m, X, 'private'); is(await reads(null, m), 'the words staff brought back stay when reported again');
  await as(A, `select public.edit_message(${m}, 'An address, this time')`); const f = await flag('message_id', m, S, 'private'); is(Boolean((await msg(m)).held_at) && !(await reads(null, m)), 'changed since, they wait again', await msg(m));
  await as(V, `select public.handle_report(${f})`); await flag('message_id', m, F, 'child'); is(await reads(null, m), '...and once staff read those, they stay');
  const d = await say(A), t = await flag('message_id', d, B, 'child'); await as(V, `update public.flags set status = 'dismissed', handled_by = '${V}' where id = ${t}`); is(Boolean((await q(`select handled_at from public.flags where id = ${t}`))[0].handled_at), 'a report closed in the table says when'); }
{ await fresh(); const when = async (f) => (await q(`select status, handled_at, extract(epoch from now() - handled_at) as ago from public.flags where id = ${f}`))[0];
  for (const [sent, name] of [["'2099-01-01'", 'a time to come'], ["'2001-01-01'", 'an old time'], ['null', 'no time']]) for (const [who, by] of [[V, 'an ArchMod'], [G, 'the appointed mod']]) {
    const f = await flag('message_id', await say(A), B, 'spam'); await as(who, `update public.flags set status = 'dismissed', handled_by = '${who}', handled_at = ${sent} where id = ${f}`);
    const first = await when(f); is(first.status === 'dismissed' && first.ago >= 0 && first.ago < 60, `${by} closing a report with ${name}: the time kept is the database's`, first);
    await attempt(who, `update public.flags set handled_at = '2099-01-01', handled_by = '${who}' where id = ${f}`); await attempt(who, `update public.flags set status = 'resolved', handled_at = '2099-01-01', handled_by = '${who}' where id = ${f}`);
    const then = await when(f); is(then.status === 'resolved' && +then.handled_at === +first.handled_at, '...and it stays that on later changes', then); }
  const m = await say(A), f = await flag('message_id', m, B, 'spam'); await attempt(V, `update public.flags set handled_at = '2099-01-01', handled_by = '${V}' where id = ${f}`); is((await when(f)).handled_at === null && (await when(f)).status === 'open', 'an open report has none');
  for (const more of ["status, handled_at) values ('spam', 'X', M, 'dismissed', now())", "handled_at) values ('spam', 'X', M, now())"]) await refused(X, `insert into public.flags (reason, reporter_id, message_id, ${more.replace("'X'", `'${X}'`).replace('M', m)}`, 'nobody sends a report already closed, or with a time');
  await fresh(); const e = await flag('message_id', m, X, 'private'); await as(V, `update public.flags set status = 'dismissed', handled_by = '${V}', handled_at = '2099-01-01' where id = ${e}`); await q(`update public.flags set handled_at = handled_at - interval '1 minute' where id = ${e}`); await as(A, `select public.edit_message(${m}, 'Changed since')`);
  await flag('message_id', m, S, 'child'); is(Boolean((await msg(m)).held_at), 'so a time sent ahead never covers words changed later'); }
// 4. The words before an edit.
{ await fresh(); const m = await say(A); await as(A, `select public.edit_message(${m}, 'Tidier')`); const earlier = async (who) => { const r = await attempt(who, `select body from public.chat_message_edits where message_id = ${m}`); return typeof r === 'string' ? 0 : r.length; };
  is(await earlier(G) === 1 && await earlier(S) === 1 && await earlier(V) === 1 && await earlier(F) === 1 && !(await earlier(X)) && !(await earlier(A)) && !(await earlier(null)), "a message's earlier words are its moderators', the ArchMods' and the Admin's");
  const f = await flag('message_id', m, B, 'private'); is(!(await earlier(G)) && !(await earlier(S)) && await earlier(V) === 1 && await earlier(F) === 1 && !(await earlier(A)) && !(await earlier(X)) && !(await earlier(null)), 'while it waits, only an ArchMod and the Admin read them', [await earlier(G), await earlier(S), await earlier(V), await earlier(F)]);
  await as(V, `select public.handle_report(${f})`); is(await earlier(G) === 1, '...and then as before');
  for (const who of [G, V, A]) await refused(who, `update public.chat_message_edits set body = 'x' where message_id = ${m}`, 'nobody changes them'); }
// 5. An everyday report closed beside a serious one.
for (const who of [V, F]) for (const hide of [false, true]) { await fresh(); const m = await say(A), s = await flag('message_id', m, B, 'private'), e = await flag('message_id', m, X, 'spam'), e2 = await flag('message_id', m, S, 'rude');
  await as(who, `select public.handle_report(${e}, ${hide}, 'An advert')`);
  is((await row(e)).status === 'resolved' && (await row(e2)).status === 'resolved' && (await row(s)).status === 'open' && await notices(s, true) === 'FV' && (await msg(m)).held_at && !(await reads(null, m)), `${NAME[who]} closing an everyday report${hide ? ', hiding,' : ''} leaves the serious one open and unread, and the message waiting`, [await row(s), await msg(m)]);
  await as(who, `select public.handle_report(${s}, ${hide})`); is((await row(s)).status === 'resolved' && !(await msg(m)).held_at && await reads(null, m) === !hide, '...until that one is closed', await msg(m)); }
{ await fresh(); const m = await say(A), s = await flag('message_id', m, B, 'child'), e = await flag('message_id', m, X, 'spam'); await as(V, `select public.handle_report(${s})`); is((await row(e)).status === 'resolved' && await reads(null, m), 'closing the serious one closes the everyday ones with it'); }
{ await fresh(); const m = await say(A), s = await flag('message_id', m, B, 'threat'), e = await flag('message_id', m, X, 'spam'); await as(V, `select public.handle_report(${e}, true)`); is((await row(s)).status === 'open' && (await msg(m)).removed_by === V, 'the same for a threat: hidden by the everyday one, and still open to be read'); }
await fresh();

console.log('Reporting a person');
await q("update public.flags set created_at = now() - interval '2 hours'; ").catch(() => {});
await db.exec(`update public.profiles set display_name = 'Rude Name', username = 'rude_name' where id = '${A}'; update public.profiles set display_name = 'Lena' where id = '${B}'; update public.profiles set display_name = 'Gus' where id = '${G}'; update public.profiles set display_name = 'Vera' where id = '${V}'; update public.profiles set display_name = 'Matt' where id = '${F}'; update public.flags set created_at = now() - interval '2 hours'`);
const person = async (about, who = B, reason = 'rude') => { await as(who, `insert into public.flags (profile_id, reason, note, reporter_id, profile_named, game_id) values ('${about}', '${reason}', 'Look at the name', '${who}', 'Made up', '${HADES}')`); return (await q(`select id from public.flags where profile_id = '${about}' and reporter_id = '${who}' and status = 'open'`))[0].id; };
const fp = await person(A);
is(await notices(fp) === 'FV', "the ArchMod and the Admin are told, no game's mod", await notices(fp));
{ const r = (await room(V)).find((r) => r.id === fp); is(r?.can_act && r.profile_id === A && r.author_id === A && r.author_username === 'rude_name' && r.body === 'Rude Name · rude_name' && r.game_id === null, 'they read who it is about and what they were called then', r); }
for (const [who, name] of [[null, 'a visitor'], [A, 'the person reported'], [X, 'a stranger'], [S, "a game's starter"], [G, 'the appointed mod']]) {
  const r = await attempt(who, `select id from public.flags where id = ${fp}`); is(typeof r === 'string' || !r.length, `${name} reads nothing of it`, r);
  await attempt(who, `update public.flags set status = 'dismissed', handled_by = '${who ?? B}' where id = ${fp}`); await refused(who, `select public.handle_report(${fp})`, '...nor closes it', /yours to handle|permission denied/);
}
is(!(await inbox(A, 'report_new')).length && (await row(fp)).status === 'open', 'the person hears nothing, and it is still open');
{ const r = (await room(G)).find((r) => r.id === fp); is(r && !r.can_act && !r.reporter_id && !r.note, "a game's mod sees one is open, as with any outside their game, not who sent it", r); }
await refused(B, `insert into public.flags (profile_id, reason, reporter_id) values ('${B}', 'rude', '${B}')`, "you can't report yourself", /That's you/);
await refused(B, `insert into public.flags (profile_id, reason, reporter_id) values ('${A}', 'spam', '${B}')`, 'one open report each about a person', /flags_reporter_profile_key/);
await refused(null, `insert into public.flags (profile_id, reason, reporter_id) values ('${A}', 'spam', '${B}')`, "a visitor can't"); await refused(X, `insert into public.flags (profile_id, reason, reporter_id) values ('${A}', 'spam', '${B}')`, 'nobody does in another name');
await refused(X, `insert into public.flags (profile_id, message_id, reason, reporter_id) values ('${A}', ${held}, 'spam', '${X}')`, 'a report is about one thing', /flags_one_target/);
{ const fv = await person(V); is(await notices(fv) === 'F' && !(await room(V)).some((r) => r.id === fv) && !(await as(V, 'select * from public.staff_feed(null, 200)')).some((r) => r.ref_id === fv), 'one about an ArchMod is for the Admin, and the ArchMod finds nothing'); await refused(V, `select public.handle_report(${fv})`, '...nor closes it', /yours to handle/); await as(F, `select public.handle_report(${fv})`); }
await refused(V, `select public.handle_report(${fp}, true)`, 'a person can\'t be hidden', /Only a message or a sheet/);
await as(V, `select public.handle_report(${fp}, false, 'Reset it')`); is((await row(fp)).status === 'resolved' && await notices(fp, true) === '', 'the ArchMod closes it, and its notices are read');
{ const other = await person(S, X, 'spam'), again = await person(A); is(again !== fp, 'once closed, they can be reported again'); await as(V, `select public.handle_report(${again})`); is((await row(other)).status === 'open', 'closing one leaves the reports about others alone'); }
{ const l = (await as(V, 'select * from public.staff_log(null, 200)')).find((l) => l.action === 'report_handled' && l.target === A && l.reason === 'Reset it'); is(l?.actor === V, 'the log says who closed it, and about whom', l); }

console.log('Resetting a name');
const reset = (who, whom, what = 'both', reason = 'That name is hurtful') => attempt(who, `select public.reset_name('${whom}', '${what}', '${reason}') as n`);
const called = async (who) => (await q(`select display_name, username from public.profiles where id = '${who}'`))[0];
for (const [who, name] of [[null, 'a visitor'], [X, 'a stranger'], [S, "a game's starter"], [G, 'an appointed mod'], [A, 'the person']]) { const r = await reset(who, B); is(/Only an ArchMod|permission denied/.test(r), `${name} can't`, r);
  const u = await attempt(who, `update public.profiles set display_name = 'Taken over' where id = '${B}' returning id`); is(typeof u === 'string' || !u.length, '...nor in the table', u); }
is(/only the Admin/.test(await reset(V, F)) && (await called(F)).display_name === 'Matt', "an ArchMod can't reset the Admin's"); is(/That's you/.test(await reset(V, V)), 'nor their own');
await q(`insert into public.moderators (profile_id, game_id) values ('${X}', null)`); is(/only the Admin/.test(await reset(V, X)), "nor another ArchMod's"); await q(`delete from public.moderators where profile_id = '${X}' and game_id is null`);
is(/Say why/.test(await reset(V, A, 'both', 'x')) && /Pick the name/.test(await reset(V, A, 'all')), 'they say why, and what');
await q(`update public.profiles set display_name = 'Villager' where id = '${X}'`);
{ const r = await reset(V, A); is(r[0]?.n === 'Villager 2', 'it becomes the next free name', r); const c = await called(A); is(c.username === 'villager_11111111', '...and the username its first form', c); }
{ const i = (await inbox(A, 'name_reset'))[0]; is(i?.reason === 'That name is hurtful' && i.body.includes('Villager 2') && !JSON.stringify(i).includes(V), 'they read what they are called and why, not by whom', i); }
{ const v = (await as(V, 'select * from public.staff_log(null, 5)')).find((l) => l.action === 'name_reset'), g = (await as(G, 'select * from public.staff_log(null, 5)')).find((l) => l.action === 'name_reset');
  is(v?.subject === 'Rude Name · rude_name' && v.reason === 'That name is hurtful' && v.target === A && v.actor === V, 'the log keeps what it was, who and why', v); is(!g?.subject, "...and a game's mod doesn't read the old name there", g); }
is((await q(`select 1 from public.write_log where who = '${V}' and kind = 'name'`)).length === 0, "it isn't counted as the ArchMod's own change");
await refused(A, `update public.profiles set display_name = 'Rude Name' where id = '${A}'`, "they can't change the name back", /You can pick another from/); await refused(A, `update public.profiles set username = 'rude_name' where id = '${A}'`, '...nor the username', /You can pick another from/);
await refused(A, `delete from public.write_log where who = '${A}'`, '...nor clear what keeps it');
is(/nothing to reset/.test(await reset(V, A)), 'there is nothing to reset twice');
await q(`update public.write_log set at = now() - interval '8 days' where who = '${A}'`); await as(A, `update public.profiles set display_name = 'Aster' where id = '${A}'`); is((await called(A)).display_name === 'Aster', 'after 7 days they pick another');
{ await reset(V, A, 'name'); await as(A, `update public.profiles set username = 'aster' where id = '${A}'`); is((await called(A)).username === 'aster', 'with only the name reset, the username is theirs to change'); }
is((await reset(F, V, 'name'))[0]?.n?.startsWith('Villager'), "the Admin can reset an ArchMod's"); 
{ await q(`insert into public.write_log (who, kind) select '${V}', 'reset_name' from generate_series(1, 60)`); is(/60 name resets a day/.test(await reset(V, B)), '60 a day'); }
await as(B, `update public.profiles set display_name = 'Lena Rose' where id = '${B}'`); is((await called(B)).display_name === 'Lena Rose', "everyone else changes theirs as before");
is((await q(`select status from public.flags where id = ${early}`))[0].status === 'open', 'a report from before all this still waits');
for (const fn of ["serious_reason('child')", "holding_reason('child')", `hold_news(${held}, 'a', 'b')`]) for (const who of [null, X]) await refused(who, `select public.${fn}`, `${fn.split('(')[0]} isn't for ${who ? 'villagers' : 'visitors'}`);
