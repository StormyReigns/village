// Checks who can see and close a report (20270121000000_who_closes_reports.sql) on an in-memory Postgres: every direct read and write, and
// every function that touches one, as a visitor, a stranger, a new game's starter, an appointed mod, an ArchMod and the Admin.
// Usage: node supabase/tests/who-closes-reports-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270121000000_who_closes_reports.sql';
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
const say = async (who, game = HADES) => (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', 'Words ${++n}') returning id`))[0].id;
const flag = async (col, val, who = B, reason = 'rude') => { await as(who, `insert into public.flags (${col}, reason, note, reporter_id) values ('${val}', '${reason}', 'Please look', '${who}')`); return (await q(`select id from public.flags where ${col} = '${val}' and reporter_id = '${who}'`))[0].id; };
const row = async (f) => (await q(`select status, handled_by, reporter_id, note from public.flags where id = ${f}`))[0];
const notices = async (f, unread) => (await q(`select profile_id from public.inbox where type = 'report_new' and payload ->> 'flag' = '${f}'${unread ? ' and read_at is null' : ''}`)).map((r) => NAME[r.profile_id]).sort().join('');

console.log('Running it');
await flag('message_id', await say(A)); const was = JSON.stringify([await q('select * from public.flags'), await q('select id, read_at from public.inbox order by id'), await q('select * from public.moderators order by id')]);
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(JSON.stringify([await q('select * from public.flags'), await q('select id, read_at from public.inbox order by id'), await q('select * from public.moderators order by id')]) === was, 'it changes no report, notice or moderator');
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('Who is told');
const m1 = await say(A), f1 = await flag('message_id', m1);
is(await notices(f1) === 'FGV', "the appointed mod, the ArchMod and the Admin, not the game's starter", await notices(f1));
is((await q(`select payload from public.inbox where type = 'report_new' and profile_id = '${F}' and payload ->> 'flag' = '${f1}'`))[0].payload.message === m1, 'and it opens on the reported message');
is((await q(`select 1 from public.inbox where type = 'report_sent' and profile_id = '${B}' and payload ->> 'flag' = '${f1}'`)).length === 1, 'the reporter hears it was sent');
const lone = await flag('message_id', await say(A, OTHER));
is(await notices(lone) === 'FV', 'a game with only its starter: the ArchMod and the Admin', await notices(lone));

console.log('Direct reads and writes');
const COLS = ['id', 'reporter_id', 'note', 'reason', 'handled_by', 'created_at'];
const closed = (who) => `update public.flags set status = 'dismissed', handled_by = '${who}', handled_at = now() where id = ${f1}`;
for (const [who, name] of [[null, 'a visitor'], [X, "another game's starter"], [A, 'the person reported'], [S, "the game's starter"]]) {
  for (const c of COLS) { const r = await attempt(who, `select ${c} from public.flags where id = ${f1}`); is(typeof r === 'string' || !r.length, `${name} reads no ${c}`, r); }
  const all = await attempt(who, 'select id from public.flags'); is(typeof all === 'string' || !all.length, '...nor any row at all', all);
  await attempt(who, closed(who ?? B)); await attempt(who, `update public.flags set status = 'resolved' where status = 'open'`); await attempt(who, `delete from public.flags where id = ${f1}`);
  await attempt(who, `update public.flags set note = 'x', reporter_id = '${who ?? B}' where id = ${f1}`);
  const r = await row(f1); is(r.status === 'open' && r.reporter_id === B && r.note === 'Please look' && await notices(f1, true) === 'FGV', '...and changes none, and every notice stays unread', r);
  await refused(who, `select public.handle_report(${f1})`, '...nor closes it by the function', /yours to handle|permission denied/);
  await refused(who, `select public.handle_report(${f1}, true)`, '...nor by hiding it there', /yours to handle|permission denied/);
  for (const fn of ['staff_reports', 'staff_feed', 'staff_log']) await refused(who, `select * from public.${fn}()`, `...nor opens ${fn}`, /for moderators|permission denied/);
  await refused(who, `insert into public.flags (message_id, reason, reporter_id) values (${m1}, 'spam', '${G}')`, '...nor reports in another name');
}
is((await q('select 1 from public.flags where status <> \'open\'')).length === 0, 'after all that, every report is open');
is((await as(B, `select id, note from public.flags where id = ${f1}`)).length === 1, 'the reporter still reads their own');
await attempt(B, closed(B)); is((await row(f1)).status === 'open', '...and can’t close it');
await refused(null, `select public.may_close_report('${HADES}')`, 'a visitor can’t ask the rule'); await refused(null, `select * from public.reported_here('${HADES}')`, 'nor the list for moderators');

console.log('What the starter sees and does');
const here = async (who, g = HADES) => as(who, `select * from public.reported_here('${g}')`);
{ await flag('message_id', m1, X, 'spam'); const l = await here(S);
  is(l.length === 2 && l.some((r) => r.message_id === m1), 'which messages are reported, once each however many reported it', l);
  is(Object.keys(l[0]).join() === 'message_id,draft_id,question_id,video_id,tier_placement_id,community_id', '...and nothing about the report', Object.keys(l[0])); }
for (const [who, name] of [[X, "another game's starter"], [B, 'the reporter'], [A, 'the person reported']]) is((await here(who)).length === 0, `${name} gets an empty list`);
is((await here(S, OTHER)).length === 0, 'the starter gets nothing of another game');
{ const own = await say(S), fo = await flag('message_id', own); is(!(await here(S)).some((r) => r.message_id === own) && await notices(fo) === 'FGV', 'nor that a message of their own was reported');
  is((await here(G)).some((r) => r.message_id === own), '...which the appointed mod sees'); }
await as(S, `update public.chat_messages set spoiler = true where id = ${m1}`);
is((await q(`select spoiler from public.chat_messages where id = ${m1}`))[0].spoiler === true, 'they can still mark it a spoiler');
await as(S, `update public.chat_messages set removed_at = now(), removed_by = '${S}' where id = ${m1}`);
is((await q(`select removed_by from public.chat_messages where id = ${m1}`))[0].removed_by === S, '...and hide it');
is((await row(f1)).status === 'open' && await notices(f1, true) === 'FGV' && !(await here(S)).some((r) => r.message_id === m1), '...which leaves their list, and still waits for staff');
{ const r = (await as(V, 'select * from public.staff_reports()')).find((r) => r.id === f1); is(r?.hidden && r.can_act && r.body && r.reporter_id === B, 'staff read it as before, hidden or not', r); }
is((await as(S, `select public.ban_villager('${A}', '${HADES}', 'Being rude') as id`))[0].id > 0, 'a 1-hour ban is still theirs to give');
await db.exec('update public.mutes set lifted_at = now()');

console.log('Dealing with the thing itself');
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${HADES}', 'people', 'People', 'People', 0) on conflict do nothing;
  insert into public.game_blocks (game_id, block_key, page_key, type, title) values ('${HADES}', 'units', 'people', 'characters', 'Units');`);
const draft = async (nm) => (await as(A, `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('${HADES}', 'units', 'fact', '${nm}', '{"name":"${nm}","sections":[],"categories":{}}', '${A}') returning id`))[0].id;
const video = async (who, yt) => (await as(who, `insert into public.videos (card_id, youtube_id, added_by) select card_id, '${yt}', '${who}' from public.drafts where card_id is not null and game_id = '${HADES}' limit 1 returning id`))[0].id;
const each = async (who) => {
  const d = await draft(`Unit ${++n}`), fd = await flag('draft_id', d); await as(who, `select public.ship_draft('${d}')`);
  const v = await video(A, `vid${String(++n).padStart(8, '0')}`), fv = await flag('video_id', v); await as(who, `select public.remove_video('${v}')`);
  const c = (await db.query(`insert into public.communities (game_id, name, kind, url, pitch, listed_by, status) values ('${HADES}', 'A club', 'link', 'https://example.com/${++n}', 'Come along', '${A}', 'live') returning id`)).rows[0].id;
  await db.exec(`update public.communities set status = 'live' where id = '${c}'`); const fc = await flag('community_id', c); await as(who, `select public.remove_community('${c}')`);
  const t = (await db.query(`with l as (insert into public.tier_lists (profile_id, game_id, block_key, kind, title) values ('${A}', '${HADES}', 'units', 'unique', 'List ${++n}') returning id)
    insert into public.tier_placements (list_id, card_id, tier_key, position, reason) select l.id, d.card_id, 's', 0, 'Rude words ${n}' from l, public.drafts d where d.id = '${d}' returning id`)).rows[0].id;
  const ft = await flag('tier_placement_id', t); await as(who, `select public.remove_tier_reason('${t}')`);
  return { did: [(await q(`select coalesce(reason, 'gone') as status from public.tier_placements where id = '${t}'`))[0].status, (await q(`select status from public.drafts where id = '${d}'`))[0].status, (await q(`select status from public.videos where id = '${v}'`))[0].status, (await q(`select status from public.communities where id = '${c}'`))[0].status].join(), reports: [await row(fd), await row(fv), await row(fc), await row(ft)], unread: [await notices(fd, true), await notices(fv, true), await notices(fc, true), await notices(ft, true)] };
};
{ const r = await each(S); is(r.did === 'gone,stable,removed,removed', 'the starter publishes a Draft, takes down a video, a community and a tier list’s reason', r.did);
  is(r.reports.every((x) => x.status === 'open') && r.unread.every((x) => x === 'FGV'), '...and the reports on them still wait, unread, for staff', r); }
{ const r = await each(G); is(r.did === 'gone,stable,removed,removed' && r.reports.every((x) => x.status === 'resolved' && x.handled_by === G) && r.unread.every((x) => x === ''), 'the appointed mod does, and the reports close, as before', r); }
{ const v = await video(X, 'ownvideo001'), f = await flag('video_id', v); await as(X, `select public.remove_video('${v}')`); is((await row(f)).status === 'open', 'taking your own video away doesn’t close the report on it'); }

console.log('Chosen staff');
for (const [who, name] of [[G, 'the appointed mod'], [V, 'the ArchMod'], [F, 'the Admin']]) {
  const m = await say(A), f = await flag('message_id', m), f2 = await flag('message_id', m, X), t = await as(who, `select reporter_id, note from public.flags where id = ${f}`);
  is(t[0]?.reporter_id === B && t[0].note === 'Please look', `${name} reads who reported, and their note`, t);
  const s = (await as(who, 'select * from public.staff_reports()')).find((r) => r.id === f); is(s?.can_act && s.reporter_id === B && s.note === 'Please look', '...in the Staff room too', s);
  await as(who, `select public.handle_report(${f}, true, 'Rude')`);
  is([await row(f), await row(f2)].every((r) => r.status === 'resolved' && r.handled_by === who) && await notices(f, true) === '' && (await q(`select removed_by from public.chat_messages where id = ${m}`))[0].removed_by === who, '...closes it with every other on it, hides the message, and the notices are read');
  is((await as(who, 'select * from public.staff_log()')).find((l) => l.action === 'report_handled')?.reason === 'Rude', '...with a line in the log, and why');
  const by = await flag('message_id', await say(A)); await as(who, `update public.flags set status = 'dismissed', handled_by = '${who}', handled_at = now() where id = ${by}`); is((await row(by)).status === 'dismissed', '...and from the Notice Board');
}
{ const f = await flag('message_id', await say(G)); await refused(G, `select public.handle_report(${f})`, 'nobody closes a report about themselves', /yours to handle/); is(await notices(f) === 'FV' && (await as(G, `select id from public.flags where id = ${f}`)).length === 0, '...or hears of it'); }

console.log('Appointed in one game, the starter of another');
await db.exec(`update public.flags set created_at = now() - interval '2 hours'`);  // 20 reports an hour is another rule
await as(V, `select public.appoint_moderator('${X}', '${HADES}')`);
{ const f = await flag('message_id', await say(A, OTHER)); const s = (await as(X, 'select * from public.staff_reports()')).find((r) => r.id === f), feed = (await as(X, 'select * from public.staff_feed()')).find((r) => r.kind === 'flag' && r.ref_id === f);
  is(s && !s.can_act && s.reporter_id === null && s.note === null, 'their own started game’s report shows, without who or what they wrote', s);
  is(feed && feed.who === null && feed.detail === null, '...in the feed too', feed);
  is((await as(X, `select id from public.flags where id = ${f}`)).length === 0, '...and not in the table');
  await refused(X, `select public.handle_report(${f})`, '...nor can they close it', /yours to handle/);
  await as(F, `select public.handle_report(${f}, false, 'Talked to them')`);
  const l = (await as(X, `select * from public.staff_log(null, 50, '${OTHER}')`)).find((x) => x.action === 'report_handled'), h = (await as(X, 'select * from public.staff_feed()')).find((r) => r.kind === 'report_handled' && r.ref_id === f);
  is(l && l.reason === null && h?.detail === 'resolved', '...and once it’s closed, not why', [l, h]); }

console.log('No one signed in');
{ const f = lone; await db.exec(`update public.flags set status = 'resolved' where id = ${f}`); is((await row(f)).status === 'resolved' && await notices(f, true) === '', 'the SQL Editor closes one as before'); }
