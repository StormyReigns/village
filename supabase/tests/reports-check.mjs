// Checks 20261227000000_reports_reach_staff.sql: a report pings everyone who can act on it and nobody else, the person
// reported learns nothing even when they're staff, handling it clears the notices, and direct table writes are refused.
// From 20270121000000_who_closes_reports.sql, a game's reports are for the mods chosen for it (M and N here), not someone who only
// started it (S): who-closes-reports-check.mjs tries that rule from every side.
// Usage: node supabase/tests/reports-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_reports_reach_staff'));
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
const run = async (f) => { try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// A writes and B reports; M moderates Fortune's Weave, N another game; V is Village-wide; F is the Founder; S starts a game.
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, M, N, V, F, S] = [1, 2, 3, 4, 5, 6, 7].map(id), name = { [A]: 'A', [B]: 'B', [M]: 'M', [N]: 'N', [V]: 'V', [F]: 'F', [S]: 'S' };
await db.exec(`
  insert into auth.users (id) values ${[A, B, M, N, V, F, S].map((x) => `('${x}')`)};
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${N}', 'oot'), ('${V}', null);
  update public.profiles set is_founder = true where id = '${F}';
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
async function refused(who, text, m, why = /permission denied|row-level security/) { try { await as(who, text); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } }
let n = 0;
const say = async (who, scope = 'game', game = 'fw') => {
  if (scope === 'game') return (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', 'Words ${++n}') returning id`))[0].id;
  return (await as(who, `insert into public.chat_messages (scope, author_id, body, topic_id) select '${scope}', '${who}', 'Words ${++n}', id from public.chat_topics where scope = '${scope}' limit 1 returning id`))[0].id;
};
const report = async (who, mid) => { await as(who, `insert into public.flags (message_id, reason, note, reporter_id) values (${mid}, 'rude', 'Please look', '${who}')`); return (await q(`select id from public.flags where message_id = ${mid} and reporter_id = '${who}'`))[0].id; };
const pinged = async (f, unread = false) => (await q(`select profile_id from public.inbox where type = 'report_new' and payload ->> 'flag' = '${f}' ${unread ? 'and read_at is null' : ''}`)).map((r) => name[r.profile_id]).sort().join('');

const old = await report(B, await say(A));
is(await pinged(old) === '', 'before: a report pings nobody');
await run(mine); await run(mine);
is(await pinged(old) === 'FMV', 'it runs twice, and a report already waiting pings once each', await pinged(old));
const readout = (await q(readFileSync(join(dir, mine), 'utf8').split('-- 8. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'its readout says true on every line', readout);
for (const f of files.filter((f) => f > mine)) await run(f);
await db.exec(`update public.moderators set appointed_at = now() where profile_id in ('${M}', '${N}')`);

// Who hears of it
const g1 = await say(A), f1 = await report(B, g1);
is(await pinged(f1) === 'FMV', "a game message: that game's moderator, the Village-wide one and the Founder", await pinged(f1));
for (const scope of ['talk', 'site']) { const f = await report(B, await say(A, scope)); is(await pinged(f) === 'FV', `a ${scope} message: the Village-wide moderator and the Founder`, await pinged(f)); }
is(!JSON.stringify(await q(`select payload from public.inbox where type = 'report_new'`)).includes(B), 'no notice names the reporter');
is(await pinged(await report(V, await say(A))) === 'FMV', 'staff who report something are pinged like the rest');

// Reported staff learn nothing
const gm = await say(M), fm = await report(B, gm);
is(await pinged(fm) === 'FV', 'a reported moderator is not pinged', await pinged(fm));
is((await as(M, `select id from public.flags where id = ${fm}`)).length === 0, '...reads nothing of it in the table');
// The same for reported Village-wide staff, who can open the Staff Room.
const fv = await report(B, await say(V));
is(await pinged(fv) === 'FM', 'a reported Village-wide moderator is not pinged', await pinged(fv));
is((await as(V, `select id from public.flags where id = ${fv}`)).length === 0, '...reads nothing of it in the table');
is((await as(V, `select * from public.staff_reports()`)).every((r) => r.id !== fv), '...nor in the Staff Room');
is((await as(V, `select * from public.staff_feed()`)).every((r) => r.ref_id !== fv), '...nor in the feed');
const open = (await q(`select count(*)::int n from public.flags where status = 'open' and game_id = 'fw'`))[0].n;
is((await as(V, `select public.staff_stats() as s`))[0].s.games.find((g) => g.id === 'fw').flags === open - 1, '...nor in the counts');
await refused(V, `select public.handle_report(${fv})`, "...and can't handle it", /yours to handle/);
await refused(M, `select public.handle_report(${fm})`, "...and can't handle it", /yours to handle/);
await as(M, `update public.flags set status = 'dismissed', handled_by = '${M}' where id = ${fm}`);
is((await q(`select status from public.flags where id = ${fm}`))[0].status === 'open', '...nor close it through the table');
await as(V, `select public.handle_report(${fm}, false, 'Talked to them')`);
await as(F, `select public.handle_report(${fv}, false, 'Asked them')`);
is((await as(V, `select * from public.staff_feed()`)).every((r) => r.ref_id !== fv), '...nor see it handled');
is((await as(V, `select detail from public.staff_feed() where kind = 'report_handled'`))[0].detail === 'resolved: Talked to them', 'other staff see it handled, and why');

// The Staff Room's list
const seen = await as(V, `select * from public.staff_reports()`), row = seen.find((r) => r.id === f1);
is(row && row.can_act && row.body.startsWith('Words') && row.reporter_id === B && row.note === 'Please look', 'staff see every report, its words, who sent it and their note', row);
is((await as(V, `select who from public.staff_feed() where kind = 'flag' and ref_id = ${f1}`))[0].who === B, '...and in the feed');
for (const [who, m] of [[S, 'a stranger']]) for (const f of ['staff_reports', 'staff_feed', 'staff_stats']) await refused(who, `select * from public.${f}()`, `${m} can't open ${f}`, /for moderators/);
const mr = (await as(M, `select reporter_id, note from public.flags where id = ${f1}`))[0];
is(mr?.reporter_id === B && mr.note === 'Please look', "its game's moderator reads it on the Notice Board, with who sent it and their note", mr);
is((await as(N, `select id from public.flags where id = ${f1}`)).length === 0, "another game's moderator reads nothing of it");
const gone = await say(A), fg = await report(B, gone);
await as(A, `select public.remove_message(${gone})`);
const hid = (await as(V, `select hidden, body from public.staff_reports() where id = ${fg}`))[0];
is(hid.hidden && hid.body, 'a hidden message still waits, with its words');
is(seen.every((r, i) => !i || seen[i - 1].at >= r.at), 'newest first');
for (const [who, m] of [[B, 'the reporter'], [A, 'the person reported']]) await refused(who, `select * from public.staff_reports()`, `${m} can't read the list`, /for moderators/);
await refused(null, `select * from public.staff_reports()`, 'nor can a visitor');

// Handling
await refused(N, `select public.handle_report(${f1})`, "another game's moderator can't handle it", /yours to handle/);
await refused(B, `select public.handle_report(${f1}, true)`, "nor the reporter", /yours to handle/);
await refused(null, `select public.handle_report(${f1})`, 'nor a visitor');
const f2 = await report(S, g1);
await as(M, `select public.handle_report(${f1}, true, '  ')`);
const after = await q(`select status, handled_by, handled_note from public.flags where id in (${f1}, ${f2})`);
is(after.length === 2 && after.every((r) => r.status === 'resolved' && r.handled_by === M && r.handled_note === null), 'hiding it closes every report on it', after);
is((await q(`select removed_by from public.chat_messages where id = ${g1}`))[0].removed_by === M, '...and hides the message');
is(await pinged(f1, true) + await pinged(f2, true) === '' && await pinged(f1) === 'FMV', '...and clears its notices for everyone');
is((await as(A, `select id from public.chat_messages where id = ${g1}`)).length === 0 && (await as(M, `select id from public.chat_messages where id = ${g1}`)).length === 1, '...and only moderators still read it');
await refused(V, `select public.handle_report(${f1})`, 'once', /already handled/);
await as(M, `update public.flags set status = 'dismissed', handled_by = '${M}', handled_at = now() where id = ${old} and status = 'open'`);
is(await pinged(old, true) === '', "the Notice Board's own way still works, and clears them too");

// The table itself
const g3 = await say(A), f3 = await report(B, g3);
await refused(B, `select handled_note from public.flags`, "the reporter can't read why it was handled");
is((await as(B, `select id from public.flags where id = ${f3}`)).length === 1, 'they still read their own report');
await refused(null, `insert into public.flags (message_id, reason, reporter_id) values (${g3}, 'spam', '${A}')`, "a visitor can't report");
is((await as(null, `select id from public.flags`)).length === 0, 'nor read any');
await refused(S, `insert into public.flags (message_id, reason, reporter_id) values (${g3}, 'spam', '${A}')`, 'nobody reports as someone else');
await refused(S, `insert into public.flags (message_id, reason, reporter_id, handled_note) values (${g3}, 'spam', '${S}', 'x')`, 'nor arrives handled');
await refused(M, `update public.flags set reporter_id = '${M}' where id = ${f3}`, "a moderator can't rewrite one");
await refused(M, `delete from public.flags where id = ${f3}`, 'nor delete one');
await refused(M, `update public.flags set status = 'resolved', handled_by = '${V}' where id = ${f3}`, "nor close one in someone else's name");
await refused(B, `insert into public.inbox (profile_id, type) values ('${A}', 'report_new')`, "nobody writes a notice by hand");
const HG = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
is((await as(S, `select id from public.flags where id = ${f3}`)).length === 0, "a new game's starter reads no other game's reports in the table");
await refused(S, `select public.handle_report(${f3})`, '...nor handles them', /yours to handle/);
const own = await report(B, await say(A, 'game', HG));
is(await pinged(own) === 'FV' && (await as(S, `select id from public.flags where id = ${own}`)).length === 0, '...and a report in their own is for the Village-wide moderator and the Founder');
