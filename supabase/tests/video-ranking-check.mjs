// Checks 20270110000000_video_ranking.sql on an in-memory Postgres: scores follow YouTube at first and Village's own players later,
// nobody sends a score or a pin along, only moderators pin, a guide's own videos go live with it in the builder's order, details of
// videos in waiting updates are kept, and the weights are single numbers only staff change.
// Usage: node supabase/tests/video-ranking-check.mjs supabase/migrations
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
const { live_videos, best_score, ...says } = (await db.exec(readFileSync(join(dir, files.find((f) => f.includes('_video_ranking'))), 'utf8'))).at(-1).rows[0];
check(Object.values(says).every((v) => v === true) && live_videos === 0 && best_score === null, 'the SQL runs twice, and its readout is all true', says);

// ADMIN runs the village, MOD was made a moderator of fw, STARTER started another game, P and Q play.
const u = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`, [ADMIN, MOD, STARTER, P, Q, R] = [1, 2, 3, 4, 5, 9].map(u);
const CAI = u(6), GUIDE = u(7), NEWGUIDE = u(8);
const CH = 'UC' + 'a'.repeat(22), id = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, yt = (n) => `video0000${String(n).padStart(2, '0')}`;
await db.exec(`
  insert into auth.users (id) values ${[ADMIN, MOD, STARTER, P, Q, R].map((x) => `('${x}')`).join()};
  update public.profiles set created_at = now() - interval '30 days';
  update public.profiles set is_founder = true where id = '${ADMIN}';
  insert into public.games (id, title, status, preset) values ('fw', 'FW', 'live', 'tactics-rpg'), ('other', 'Other', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${MOD}', 'fw', now()), ('${STARTER}', 'other', null);
  insert into public.game_blocks (game_id, block_key, title, type) values ('fw', 'people', 'Units', 'characters'), ('fw', 'how-to', 'How to', 'guide');
  insert into public.cards (id, game_id, block_key, slug) values ('${CAI}', 'fw', 'people', 'cai'), ('${GUIDE}', 'fw', 'how-to', 'beat-it'), ('${NEWGUIDE}', 'fw', 'how-to', 'new-one');
  insert into public.youtube_channels (id, name) values ('${CH}', 'Someone');
`);
const as = async (who, sql) => {
  await db.exec(`set role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false);`);
  try { return (await db.query(sql)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const refused = async (who, sql, what, how) => { let m = null; try { await as(who, sql); } catch (e) { m = e.message; } check(m !== null && (!how || how.test(m)), what, m); };
const details = (n, views, likes, days, changed = 0) => db.exec(`insert into public.youtube_videos (youtube_id, channel_id, title, published_at, views, likes, changed_at)
  values ('${yt(n)}', '${CH}', 'V${n}', now() - interval '${days} days', ${views}, ${likes}, now() - interval '${changed} days')`);
const order = async (card = CAI) => (await db.query(`select youtube_id y from public.videos where card_id = '${card}' and status = 'live' order by pinned nulls last, score desc, created_at desc`)).rows.map((r) => Number(r.y.slice(-2))).join();
const score = async (n) => (await db.query(`select score s from public.videos where id = '${id(n)}'`)).rows[0].s;
const plays = (n, count) => db.exec(`insert into public.video_plays (video_id, viewer, day) select '${id(n)}', '${P}', current_date - g from generate_series(1, ${count}) g on conflict do nothing`);

// Ranking
await details(1, 800000, 30000, 100); await details(2, 20000, 500, 100); await details(3, 900, 20, 100); await details(4, 'null', 'null', 100);
for (const n of [3, 1, 2]) await as(P, `insert into public.videos (id, card_id, youtube_id, added_by, score, pinned) values ('${id(n)}', '${CAI}', '${yt(n)}', '${P}', 1000, 1)`);
check(await order() === '1,2,3' && await score(3) < 500, 'a new video gets its real score, whatever score or pin was sent', [await order(), await score(3)]);
check((await db.query(`select count(*)::int n from public.videos where pinned is not null`)).rows[0].n === 0, 'and no pin');
await refused(P, `update public.videos set score = 1000 where id = '${id(3)}'`, 'a player can\'t change a score', /permission/);
await refused(null, `update public.videos set pinned = 1 where id = '${id(3)}'`, 'nor a visitor a pin', /permission/);
await refused(P, `select public.score_videos()`, 'nor set the scores going', /permission/);
check((await as('service', `select public.score_videos() n`))[0].n === 0, 'nothing changed: the job writes nothing');
const steps = [];
for (const k of [0, 5, 10, 20, 100]) { await plays(3, k); await as('service', `select public.score_videos()`); steps.push([await score(3), await order()]); }
check(steps.every(([s], i) => i === 0 || s > steps[i - 1][0]) && steps[0][1] === '1,2,3' && steps.at(-1)[1] === '3,1,2', 'the least watched on YouTube climbs to the top as its Village plays grow', steps);
for (const who of [ADMIN, MOD, STARTER, Q, R]) await as(who, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${who}', 1)`);
await as('service', `select public.score_videos()`);
check((await order()).startsWith('3,2'), 'five likes lift one above a much bigger one on YouTube (Build 60)', await order());
const s2 = await score(2);
await db.exec(`insert into public.video_plays (video_id, viewer) select '${id(2)}', 'session:browser-' || g from generate_series(1, 50) g`);
await as('service', `select public.score_videos()`);
check(await score(2) === s2, 'signed-out plays move nothing');
await as(P, `insert into public.videos (id, card_id, youtube_id, added_by) values ('${id(4)}', '${CAI}', '${yt(4)}', '${P}')`);
check(await score(4) < await score(2), 'one YouTube gives no numbers for isn\'t put above the ones it does', await score(4));
await db.exec(`delete from public.video_votes where video_id = '${id(2)}'`); await as('service', `select public.score_videos()`);
await details(5, 20000, 'null', 100);
await as(P, `insert into public.videos (id, card_id, youtube_id, added_by) values ('${id(5)}', '${GUIDE}', '${yt(5)}', '${P}')`);
check(Math.abs(await score(5) - await score(2)) < 60, 'hidden likes are left out, not counted as none', [await score(5), await score(2)]);
await db.exec(`delete from public.videos where id = '${id(5)}'`);

// The weights
await refused(P, `select public.set_limit('video_rank_new', null, '{"villager": 100}')`, 'a player can\'t change a weight', /ArchMods and the Admin/);
await refused(ADMIN, `select public.set_limit('video_rank_new', null, '{"villager": 101}')`, 'a share is 100 percent at most', /from 0 to 100/);
await refused(ADMIN, `select public.set_limit('video_rank_at', null, '{"villager": 0}')`, 'busy is at least 1', /from 1 to 1000/);
await refused(ADMIN, `select public.set_limit('video_rank_new', null, '{"mod": 50}')`, 'it\'s one number, not one per role', /single number/);
await refused(ADMIN, `select public.set_limit('video_rank_new', 'fw', '{"villager": 50}')`, 'the same in every game', /same in every game/);
await as(ADMIN, `select public.set_limit('video_rank_new', null, '{"villager": 0}')`); await as(ADMIN, `select public.set_limit('video_rank_busy', null, '{"villager": 0}')`);
check(await order() === '1,2,3,4', 'with Village at 0 percent, YouTube decides, at once', await order());
check((await db.query(`select subject s from public.mod_log where action = 'limits_changed' order by id desc limit 1`)).rows[0].s.endsWith('percent: 0'), 'each change is a line in the mod log');
for (const k of ['new', 'busy']) await as(ADMIN, `select public.set_limit('video_rank_${k}', null, '{"villager": "normal"}')`);
check((await order()).startsWith('3,'), 'back to normal', await order());
check((await as(ADMIN, `select public.staff_limits() s`))[0].s.filter((x) => x.single).length === 3, 'the settings screen gets the three');
await as(ADMIN, `select public.set_limit('video', null, '{"villager": 11}')`);
check(true, 'and the other limits still change as before');

// Pinning
await refused(P, `select public.pin_video('${id(1)}', true)`, 'a player can\'t pin', /moderators/);
await refused(null, `select public.pin_video('${id(1)}', true)`, 'nor a visitor', /permission/);
await refused(STARTER, `select public.pin_video('${id(1)}', true)`, 'nor another game\'s starter', /moderators/);
await as(MOD, `select public.pin_video('${id(1)}', true)`);
check((await order()).startsWith('1,3'), 'a pinned video is first, whatever its score', await order());
await as(MOD, `select public.pin_video('${id(2)}', true)`);
check((await order()).startsWith('2,3'), 'pinning another takes its place', await order());
await as(MOD, `select public.pin_video('${id(2)}', false)`);
check((await order()).startsWith('3,'), 'and unpinning puts the score back in charge', await order());

// A guide's own videos
for (const n of [10, 11, 12, 13]) await details(n, 100 * n, 5, 10, 3);
await as(Q, `insert into public.videos (card_id, youtube_id, added_by) values ('${GUIDE}', '${yt(1)}', '${Q}')`);
const publish = async (list, card = GUIDE) => {
  const content = JSON.stringify({ name: 'Beat it', sections: [], categories: {}, ...(list === undefined ? {} : { videos: list }) });
  const { rows: [r] } = await db.query(`insert into public.card_revisions (card_id, content, created_by) values ('${card}', $1, '${P}') returning id`, [content]);
  await db.exec(`select set_config('request.jwt.claim.sub', '${MOD}', false)`);
  await db.query(`insert into public.card_pointers (card_id, channel, revision_id) values ('${card}', 'stable', ${r.id}) on conflict (card_id, channel) do update set revision_id = excluded.revision_id`);
  await db.exec(`select set_config('request.jwt.claim.sub', '', false)`);
  return r.id;
};
await publish(undefined);
check(await order(GUIDE) === '1', 'a guide without its own keeps what players added');
const second = await publish([{ id: yt(12), start: 90 }, { id: yt(10) }, { id: yt(12) }, { id: 'not a video' }, { id: yt(11), start: 'x' }]);
check(await order(GUIDE) === '12,10,11,1', 'published, its own come first in the builder\'s order, then the rest; nonsense is skipped', await order(GUIDE));
const own = (await db.query(`select start_seconds s, added_by a from public.videos where card_id = '${GUIDE}' and youtube_id = '${yt(12)}'`)).rows[0];
check(own.s === 90 && own.a === P, 'with their start time, and the writer as who added them', own);
await publish([{ id: yt(11) }, { id: yt(12) }]);
check(await order(GUIDE) === '11,12,1', 'a new order, and one taken off the list leaves the guide', await order(GUIDE));
await db.exec(`update public.card_pointers set revision_id = ${second} where card_id = '${GUIDE}'`);
check(await order(GUIDE) === '12,10,11,1', 'rolling back brings the earlier list back', await order(GUIDE));
const tenth = (await db.query(`select id from public.videos where card_id = '${GUIDE}' and youtube_id = '${yt(10)}'`)).rows[0].id;
await as(MOD, `select public.remove_video('${tenth}')`);
await publish([{ id: yt(10) }, { id: yt(12) }]);
check(await order(GUIDE) === '12,1', 'one a moderator took down stays down', await order(GUIDE));
await refused(MOD, `select public.pin_video((select id from public.videos where card_id = '${GUIDE}' and youtube_id = '${yt(12)}'), true)`, 'a guide\'s order is set in its editor, not by pinning', /in its editor/);
await publish([1, 2, 3, 4, 5].map((n) => ({ id: `limitvid00${n}` })), NEWGUIDE);
await db.exec(`update public.profiles set created_at = now() where id = '${P}'`);
await publish([1, 2, 3, 4, 5, 6].map((n) => ({ id: `limitvid00${n}` })), NEWGUIDE);
check((await db.query(`select count(*)::int n from public.videos where card_id = '${NEWGUIDE}' and status = 'live'`)).rows[0].n === 6, 'the writer\'s own limits don\'t stop a guide being published');
await refused(P, `insert into public.videos (card_id, youtube_id, added_by) values ('${CAI}', 'onemorevid1', '${P}')`, 'but they still hold for adding one by hand', /New accounts can add/);

// Waiting updates
await db.exec(`insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id) values ('fw', 'how-to', '${GUIDE}', 'fact', 'Beat it', '${JSON.stringify({ name: 'x', videos: [{ id: yt(13) }, { id: 'bad' }] })}', '${Q}'),
  ('fw', 'how-to', '${GUIDE}', 'fact', 'Odd one', '{"name": "x", "videos": "nope"}', '${Q}')`);
const ask = async () => (await as('service', 'select public.videos_to_refresh() v'))[0].v;
check((await ask()).includes(yt(13)) && !(await ask()).includes('bad'), 'the daily job asks about a video in a waiting update too');
await as('service', `select * from public.save_youtube('[]', '[]', true)`);
check((await db.query(`select 1 from public.youtube_videos where youtube_id = '${yt(13)}'`)).rows.length === 1, 'and keeps its details');
await db.exec(`update public.drafts set status = 'declined' where content ? 'videos'`);
await as('service', `select * from public.save_youtube('[]', '[]', true)`);
check((await db.query(`select 1 from public.youtube_videos where youtube_id = '${yt(13)}'`)).rows.length === 0, 'until the update is turned down');
