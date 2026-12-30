// Checks 20270115000000_video_likes.sql on an in-memory Postgres: a like always raises a video, one per account, nobody likes for someone
// else or their own, and on a guide the videos of people who didn't build it are told apart until a builder takes them in.
// Usage: node supabase/tests/video-likes-check.mjs supabase/migrations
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
const readout = (await db.exec(readFileSync(join(dir, files.find((f) => f.includes('_video_likes'))), 'utf8'))).at(-1).rows[0];
check(['a_like_raises', 'everyone_sees_the_same_order', 'settings_say_likes', 'votes_are_protected'].every((k) => readout[k] === true), 'the SQL runs twice, and its readout is all true', readout);

const u = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`, [ADMIN, MOD, STARTER, WRITER, FIXER, P, Q] = [1, 2, 3, 4, 5, 6, 7].map(u);
const CAI = u(8), GUIDE = u(9), CH = 'UC' + 'a'.repeat(22), id = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, yt = (n) => `video0000${String(n).padStart(2, '0')}`;
await db.exec(`
  insert into auth.users (id) values ${[ADMIN, MOD, STARTER, WRITER, FIXER, P, Q].map((x) => `('${x}')`).join()};
  update public.profiles set created_at = now() - interval '30 days';
  update public.profiles set is_founder = true where id = '${ADMIN}';
  insert into public.games (id, title, status, preset) values ('fw', 'FW', 'live', 'tactics-rpg'), ('other', 'Other', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${MOD}', 'fw', now()), ('${STARTER}', 'other', null);
  insert into public.game_blocks (game_id, block_key, title, type) values ('fw', 'people', 'Units', 'characters'), ('fw', 'how-to', 'How to', 'guide');
  insert into public.cards (id, game_id, block_key, slug) values ('${CAI}', 'fw', 'people', 'cai'), ('${GUIDE}', 'fw', 'how-to', 'beat-it');
  insert into public.youtube_channels (id, name) values ('${CH}', 'Someone');
  insert into public.youtube_videos (youtube_id, channel_id, title, published_at, views, likes)
    select 'video0000' || lpad(n::text, 2, '0'), '${CH}', 'V' || n, now() - interval '30 days', case n when 1 then 800000 else 2000 end, case n when 1 then 40000 else 50 end from generate_series(1, 20) n;
`);
const as = async (who, sql) => {
  await db.exec(`set role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false);`);
  try { return (await db.query(sql)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const refused = async (who, sql, what, how) => { let m = null; try { await as(who, sql); } catch (e) { m = e.message; } check(m !== null && (!how || how.test(m)), what, m); };
const add = (who, n, card = CAI) => as(who, `insert into public.videos (id, card_id, youtube_id, added_by) values ('${id(n)}', '${card}', '${yt(n)}', '${who}')`);
const like = (who, n, voter = who) => as(who, `insert into public.video_votes (video_id, voter_id, value) values ('${id(n)}', '${voter}', 1)`);
const likes = async (n) => (await as(null, `select helped h from public.video_tallies(array['${id(n)}']::uuid[])`))[0].h;
const score = async (n) => { await as('service', 'select public.score_videos()'); return (await db.query(`select score s from public.videos where id = '${id(n)}'`)).rows[0].s; };

// Every like and every play raises it, wherever it starts
const pts = async (v, l, plays, helped) => (await db.query(`select public.video_points(${v}, ${l}, now() - interval '30 days', ${plays}, ${helped}, 0, 30, 70, 20) p`)).rows[0].p;
let drops = [];
for (const [v, l] of [[5000000, 200000], [800000, 40000], [2000, 50], [0, 0]]) for (const plays of [0, 1, 5, 10, 20, 100]) {
  let was = -1;
  for (const n of [0, 1, 2, 3, 5, 10, 20, 50]) { const p = await pts(v, l, plays, n); if (p < was) drops.push([v, plays, n, was, p]); was = p; }
}
check(!drops.length, 'one more like never lowers a video, big or small on YouTube', drops);
drops = [];
for (const n of [0, 1, 5, 20]) { let was = -1; for (const plays of [0, 1, 2, 5, 10, 20, 100]) { const p = await pts(5000000, 200000, plays, n); if (p < was) drops.push([n, plays, was, p]); was = p; } }
check(!drops.length, 'nor one more play', drops);

// Liking
await add(P, 1); await add(P, 2); await add(P, 3);
const before = [await score(2), await score(3)];
check(before[0] === before[1], 'two alike start level', before);
await like(Q, 2);
check(await likes(2) === 1 && await score(2) > await score(3), 'a like counts, and lifts it above its equal at the next refresh', [await score(2), await score(3)]);
await refused(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${Q}', 1)`, 'one like per account', /duplicate key/);
await as(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${Q}', 1) on conflict (video_id, voter_id) do update set value = excluded.value`);
check(await likes(2) === 1, 'liking it again changes nothing');
await as(Q, `delete from public.video_votes where video_id = '${id(2)}' and voter_id = '${Q}'`);
check(await likes(2) === 0 && await score(2) === before[0], 'taking it back takes it off the count and the score');
await refused(null, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${Q}', 1)`, 'a visitor can\'t like', /row-level security|permission/);
await refused(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${MOD}', 1)`, 'nobody likes for someone else', /row-level security/);
await refused(P, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${P}', 1)`, 'nor the video they added', /row-level security/);
await like(MOD, 2);
await as(Q, `delete from public.video_votes where video_id = '${id(2)}'`);
check(await likes(2) === 1, 'nobody takes back someone else\'s');
const s = await score(2);
await as(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${id(2)}', '${Q}', -1)`);
check(await score(2) === s, 'an old "Didn\'t help" is kept and moves nothing');
await as(Q, `update public.video_votes set value = 1 where video_id = '${id(2)}' and voter_id = '${Q}'`);
check(await likes(2) === 2, 'and its voter can still like it');
await db.exec(`insert into public.write_log (kind, who) select 'video_votes', '${Q}' from generate_series(1, 120)`).catch((e) => check(false, 'write_log', e.message));
await refused(Q, `insert into public.video_votes (video_id, voter_id, value) values ('${id(3)}', '${Q}', 1)`, 'and there\'s an hourly limit', /slow down/i);
await refused(P, `select public.video_points(1, 1, now(), 0, 0, 0, 30, 70, 20)`, 'nobody asks for scores', /permission/);

// Added in passing
const passers = async (who = null, card = GUIDE) => (await as(who, `select v.youtube_id y from public.guide_passersby('${card}') p join public.videos v on v.id = p order by 1`)).map((r) => Number(r.y.slice(-2))).join();
let last;
const publish = async (author, list, status = 'stable') => {
  const content = JSON.stringify({ name: 'Beat it', sections: [], categories: {}, ...(list ? { videos: list.map((n) => ({ id: yt(n) })) } : {}) });
  const d = (await db.query(`insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id) values ('fw', 'how-to', '${GUIDE}', 'fact', 'Beat it', $1, '${author}') returning id`, [content])).rows[0].id;
  await db.exec(`select set_config('request.jwt.claim.sub', '${MOD}', false); update public.drafts set status = '${status}' where id = '${d}'`);
  if (status === 'stable') {
    last = (await db.query(`insert into public.card_revisions (card_id, content, draft_id, created_by) values ('${GUIDE}', $1, '${d}', '${MOD}') returning id`, [content])).rows[0].id;
    await db.exec(`insert into public.card_pointers (card_id, channel, revision_id) values ('${GUIDE}', 'stable', ${last}) on conflict (card_id, channel) do update set revision_id = excluded.revision_id`);
  }
  await db.exec(`select set_config('request.jwt.claim.sub', '', false)`);
};
await publish(WRITER); await publish(FIXER, undefined, 'open');
let n = 10;
for (const who of [WRITER, FIXER, MOD, ADMIN, STARTER, P]) await add(who, n++, GUIDE);
check(await passers() === '11,14,15', 'the writer, the game\'s moderator and the Admin built it; a waiting edit, another game\'s starter and a stranger did not', await passers());
check(await passers(P) === '11,14,15', 'everyone gets the same answer', await passers(P));
await publish(FIXER);
check(await passers() === '14,15', 'once an edit is accepted its writer is a builder', await passers());
await publish(WRITER, [15]);
check(await passers() === '14', 'a builder adding one in the editor lifts it', await passers());
check((await db.query(`select added_by a, pinned p from public.videos where id = '${id(15)}'`)).rows[0].a === P, 'and it\'s still credited to whoever added it');
await db.exec(`update public.videos set added_by = null where id = '${id(10)}'`);
check(await passers() === '10,14', 'one whose account is gone counts as in passing', await passers());
check(await passers(null, CAI) === '', 'on an entry nothing is');
await refused(P, `update public.videos set pinned = 1 where id = '${id(14)}'`, 'nobody lifts their own by hand', /permission/);
