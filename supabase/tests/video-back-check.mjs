// Checks 20270120000000_video_back.sql on an in-memory Postgres: a video its adder removed can be added back by them or by anyone, a
// moderator's takedown holds for all but that game's moderators, the limits hold, and nobody gets round it by writing the table.
// Usage: node supabase/tests/video-back-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const check = (good, m, extra) => { console.log(good ? '  ok   ' + m : `  FAIL ${m} ${extra === undefined ? '' : JSON.stringify(extra)}`); if (!good) process.exitCode = 1; };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
for (const f of files) { try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } }
const readout = (await db.exec(readFileSync(join(dir, files.find((f) => f.includes('_video_back'))), 'utf8'))).at(-1).rows[0];
check(Object.values(readout).length === 6 && Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout is all true', readout);

// MOD and MOD2 look after fw, STARTER only started another game, P and Q play, NEW joined today, GONE leaves.
const u = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`, [ADMIN, MOD, MOD2, STARTER, P, Q, NEW, GONE] = [1, 2, 3, 4, 5, 6, 7, 8].map(u);
const CAI = u(9), GUIDE = 'aaaaaaaa-1111-4000-8000-000000000000', yt = (n) => `video0000${String(n).padStart(2, '0')}`;
await db.exec(`
  insert into auth.users (id) values ${[ADMIN, MOD, MOD2, STARTER, P, Q, NEW, GONE].map((x) => `('${x}')`).join()};
  update public.profiles set created_at = now() - interval '30 days' where id <> '${NEW}';
  update public.profiles set is_founder = true where id = '${ADMIN}';
  insert into public.games (id, title, status, preset) values ('fw', 'FW', 'live', 'tactics-rpg'), ('other', 'Other', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${MOD}', 'fw', now()), ('${MOD2}', 'fw', now()), ('${GONE}', 'fw', now()), ('${STARTER}', 'other', null);
  insert into public.game_blocks (game_id, block_key, title, type) values ('fw', 'people', 'Units', 'characters'), ('fw', 'how-to', 'How to', 'guide');
  insert into public.cards (id, game_id, block_key, slug) values ('${CAI}', 'fw', 'people', 'cai'), ('${GUIDE}', 'fw', 'how-to', 'beat-it');
`);
const as = async (who, sql) => {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false);`);
  try { return (await db.query(sql)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const refused = async (who, sql, what, how) => { let m = null; try { await as(who, sql); } catch (e) { m = e.message; } check(m !== null && (!how || how.test(m)), what, m); };
const add = async (who, n, start = 0, card = CAI) => (await as(who, `select public.add_video('${card}', '${yt(n)}', ${start}) id`))[0].id;
const addSql = (n, card = CAI) => `select public.add_video('${card}', '${yt(n)}', 0)`;
const remove = (who, id) => as(who, `select public.remove_video('${id}')`);
const here = async (who, n, card = CAI) => (await as(who, `select public.video_removed_here('${card}', '${yt(n)}') r`))[0].r;
const row = async (id) => (await db.query(`select *, created_at > now() - interval '1 minute' as fresh from public.videos where id = '${id}'`)).rows[0];
const old = (id, by = '3 days') => db.exec(`update public.videos set created_at = created_at - interval '${by}' where id = '${id}'`);

// A new one
const a = await add(P, 1, 272);
let r = await row(a);
check(r.added_by === P && r.game_id === 'fw' && r.start_seconds === 272 && r.status === 'live', 'a new video is added, in the entry\'s game, at its moment', r);
await refused(Q, addSql(1), 'one that\'s there isn\'t added twice', /already on this entry/);
check(await here(P, 1) === null && await here(P, 2) === null, 'one that\'s there, or never was, wasn\'t removed');
await refused(P, `select public.add_video('${CAI}', 'nope', 0)`, 'nonsense isn\'t a video', /isn't a YouTube video/);
await refused(P, addSql(1, u(0)), 'nor is there an entry that isn\'t in the app', /isn't in the app/);

// Your own, back
await as(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${a}', '${Q}', 1)`);
await as(MOD, `insert into public.video_votes (video_id, voter_id, value) values ('${a}', '${MOD}', 1)`);
await as(Q, `insert into public.flags (video_id, reason, reporter_id) values ('${a}', 'wrong', '${Q}')`);
await db.exec(`update public.videos set pinned = 1 where id = '${a}'`);
await remove(P, a);
check(await here(P, 1) === 'yours' && await here(Q, 1) === 'player' && await here(MOD, 1) === 'player', 'removed by you says so to you, and "another player" to everyone else');
await db.exec(`update public.videos set created_at = now() - interval '50 minutes' where id = '${a}'`);
check(await add(P, 1, 90) === a, 'you add it back, and it\'s the same one');
r = await row(a);
check(r.status === 'live' && r.start_seconds === 90 && r.fresh && r.removed_by === null && r.removed_at === null && r.pinned === null, 'at its new moment, with a new first hour and no pin', r);
check((await as(null, `select helped h from public.video_tallies(array['${a}']::uuid[])`))[0].h === 2, 'its likes are kept');
check((await db.query(`select count(*)::int n from public.flags where video_id = '${a}'`)).rows[0].n === 1, 'and its report');

// Somebody else's, back
await remove(P, a);
check(await add(Q, 1) === a && (await row(a)).added_by === Q, 'one another player removed: anyone adds it back, and it\'s theirs');
check((await as(null, `select helped h from public.video_tallies(array['${a}']::uuid[])`))[0].h === 1 && !(await as(Q, `select 1 from public.video_votes where video_id = '${a}'`)).length, 'their own like goes, the others stay');
await refused(P, `select public.remove_video('${a}')`, 'whoever added it before can\'t delete it any more', /Only a moderator/);
await old(a);
await refused(Q, `select public.remove_video('${a}')`, 'and the hour runs out as always', /first hour/);

// A moderator's takedown
await db.exec(`update public.videos set created_at = now() where id = '${a}'`);
await remove(MOD, a);
check(await here(Q, 1) === 'staff' && await here(P, 1) === 'staff' && await here(MOD, 1) === 'staff', 'taken down by a moderator says "staff" to everyone, them too');
for (const [who, name] of [[Q, 'whoever added it'], [P, 'a stranger'], [STARTER, 'another game\'s starter']]) await refused(who, addSql(1), `${name} can't add it back`, /moderator took this video down/);
await remove(Q, a);
check((await row(a)).removed_by === MOD && await here(Q, 1) === 'staff', '"deleting" it after the takedown doesn\'t make it theirs');
await refused(Q, addSql(1), 'so it still can\'t come back that way', /moderator took this video down/);
check(await add(MOD2, 1) === a && (await row(a)).status === 'live', 'another of the game\'s moderators can');
check((await db.query(`select count(*)::int n from public.mod_log where action = 'video_restored' and actor = '${MOD2}' and target = '${Q}' and ref = '${a}'`)).rows[0].n === 1, 'and it\'s in the log');
const b = await add(MOD, 2);
await remove(MOD, b);
check(await here(P, 2) === 'player', 'a moderator deleting one they added themselves is no takedown');
await add(P, 2);

// Accounts that are gone
const c = await add(P, 3);
await remove(GONE, c);
await db.exec(`delete from public.moderators where profile_id = '${GONE}'; delete from public.profiles where id = '${GONE}'`);
check((await row(c)).removed_by === null && await here(P, 3) === 'staff', 'a takedown holds after the moderator\'s account is gone', await row(c));
await refused(P, addSql(3), 'for whoever added it too', /moderator took this video down/);

// A guide's own, taken off its list
const publish = async (list) => {
  const content = JSON.stringify({ name: 'Beat it', sections: [], categories: {}, videos: list.map((n) => ({ id: yt(n) })) });
  await db.exec(`select set_config('request.jwt.claim.sub', '${MOD}', false)`);
  const d = (await db.query(`insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id) values ('fw', 'how-to', '${GUIDE}', 'fact', 'Beat it', $1, '${P}') returning id`, [content])).rows[0].id;
  const rev = (await db.query(`insert into public.card_revisions (card_id, content, draft_id, created_by) values ('${GUIDE}', $1, '${d}', '${MOD}') returning id`, [content])).rows[0].id;
  await db.exec(`insert into public.card_pointers (card_id, channel, revision_id) values ('${GUIDE}', 'stable', ${rev}) on conflict (card_id, channel) do update set revision_id = excluded.revision_id; select set_config('request.jwt.claim.sub', '', false)`);
};
await publish([10, 11]); await publish([11]);
check(await here(Q, 10, GUIDE) === 'player', 'taken off a guide\'s list by an update a moderator published: no takedown', await here(Q, 10, GUIDE));
const g = await add(Q, 10, 0, GUIDE);
check((await row(g)).status === 'live' && (await row(g)).pinned === null, 'so it can be added under the guide again');
await publish([10, 11]);
check((await row(g)).pinned === 1, 'and the guide can still take it in');

// The limits
const n1 = await add(NEW, 20), n2 = await add(NEW, 21); await add(NEW, 22);
await remove(NEW, n1);
await refused(NEW, addSql(23), 'a new account\'s 4th in a day is refused, as before', /New accounts can add 3/);
await refused(NEW, addSql(20), 'adding one back counts the same', /New accounts can add 3/);
await old(n2); await old(n1);  // one of its three is from today now
check(await add(NEW, 20) === n1 && (await row(n1)).fresh, 'once there\'s room it comes back, and counts from today');
await add(NEW, 24);
await refused(NEW, addSql(25), 'so with one more the day is full again', /New accounts can add 3/);
await db.exec(`insert into public.write_log (kind, who) select 'video_back', '${P}' from generate_series(1, 20)`);
const p2 = (await db.query(`select id from public.videos where youtube_id = '${yt(2)}'`)).rows[0].id;
await remove(P, p2);
await refused(P, addSql(2), 'and there\'s a limit an hour on bringing back', /20 videos brought back an hour/);
await db.exec(`delete from public.write_log where kind = 'video_back'; insert into public.mutes (profile_id, game_id, reason, muted_by) values ('${P}', 'fw', 'Testing', '${MOD}')`).catch((e) => check(false, 'the mute is set up', e.message));
await refused(P, addSql(2), 'a muted player brings nothing back', /muted/);
await refused(P, addSql(30), 'nor adds a new one', /muted/);

// Straight at the table, and signed out
await refused(null, addSql(40), 'a visitor can\'t add', /permission/);
await refused(null, `select public.video_removed_here('${CAI}', '${yt(1)}')`, 'nor ask what was removed', /permission/);
await refused(null, `select public.remove_video('${n1}')`, 'nor remove one just added', /permission/);
for (const [who, name] of [[null, 'a visitor'], [Q, 'a stranger'], [STARTER, 'another game\'s starter']]) {
  await refused(who, `update public.videos set status = 'live' where id = '${c}'`, `${name} can't flip it back in the table`, /permission/);
  await refused(who, `delete from public.videos where id = '${c}'`, `${name} can't clear it out of the way`, /permission/);
  await refused(who, `select public.video_removal(v) from public.videos v`, `${name} can't ask the inner function`, /permission/);
}
await refused(Q, `insert into public.videos (card_id, youtube_id, added_by) values ('${CAI}', '${yt(3)}', '${Q}')`, 'adding a taken-down one straight in still fails', /duplicate key/);
await refused(Q, `insert into public.videos (card_id, youtube_id, added_by) values ('${CAI}', '${yt(3)}', '${Q}') on conflict (card_id, youtube_id) do update set status = 'live'`, 'also as an upsert', /permission/);
await as(Q, `insert into public.videos (card_id, youtube_id, added_by) values ('${CAI}', '${yt(41)}', '${Q}')`);
check(await here(Q, 41) === null, 'the site as it is still adds straight in');
check(!(await as(P, `select 1 from public.videos where id = '${n1}' and status = 'removed'`)).length && (await as(Q, `select 1 from public.videos where youtube_id = '${yt(3)}'`)).length === 0, 'and a player can\'t read other people\'s removed videos');
