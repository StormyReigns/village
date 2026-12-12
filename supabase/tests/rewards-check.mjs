// Checks the first rewards (20261212000000_rewards.sql) on an in-memory Postgres with the same
// Supabase-like stubs as inbox-check.mjs: Founding Builder numbered in order (past Builders filled in
// quietly, the Founder left out, a cap, never twice), badge news, Market Day thanks kept once per
// week, "Your fix is live" saying when an entry is new, Discord's new kind, creator notes for
// moderators only, and that players can't award themselves anything.
// Usage: node supabase/tests/rewards-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const check = (cond, m, got) => (cond ? ok(m) : bad(m + (got === undefined ? '' : ` (got ${JSON.stringify(got)})`)));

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
const MOD = '11111111-1111-1111-1111-111111111111', A = '22222222-2222-2222-2222-222222222222', B = '33333333-3333-3333-3333-333333333333';
const OLD1 = '44444444-4444-4444-4444-444444444444', OLD2 = '55555555-5555-5555-5555-555555555555', FOUNDER = '66666666-6666-6666-6666-666666666666';
const C = '77777777-7777-7777-7777-777777777777';
for (const f of files) {
  // Builders from before the rewards: two villagers (the second one first) and the Founder.
  if (f.includes('_rewards')) {
    await db.exec(`
      insert into auth.users (id) values ('${OLD1}'), ('${OLD2}'), ('${FOUNDER}');
      update public.profiles set is_founder = true where id = '${FOUNDER}';
      insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
      insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, decided_at) values
        ('fw', 'classes', 'fact', 'Long ago', '{"name":"Long ago"}', '${OLD1}', 'stable', now() - interval '40 days'),
        ('fw', 'classes', 'fact', 'Longer ago', '{"name":"Longer ago"}', '${OLD2}', 'stable', now() - interval '50 days'),
        ('fw', 'classes', 'fact', 'Lately', '{"name":"Lately"}', '${OLD1}', 'stable', now() - interval '20 days'),
        ('fw', 'classes', 'fact', 'Founding', '{"name":"Founding"}', '${FOUNDER}', 'stable', now() - interval '60 days');`);
  }
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_rewards'))), 'utf8'));
ok('migrations applied, and the rewards SQL runs twice');

await db.exec(`
  insert into auth.users (id, raw_user_meta_data) values ('${MOD}', '{"full_name":"Matt"}'), ('${A}', '{"full_name":"Ana"}'), ('${B}', '{"full_name":"Ben"}'), ('${C}', '{}');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'fw');
  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('fw', 'classes', 'Classes', 'Classes', 'Users', 'indigo', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'classes', 'Classes', 'classes', 'classes');
`);

const asUser = async (uid, sql) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const one = async (uid, sql) => (await asUser(uid, sql)).rows[0];
const rows = async (sql) => (await db.query(sql)).rows;
const inbox = async (who, type) => rows(`select * from public.inbox where profile_id = '${who}'${type ? ` and type = '${type}'` : ''} order by id`);
const draft = (uid, name) =>
  `insert into public.drafts (game_id, block_key, kind, title, content, author_id)
   values ('fw', 'classes', 'fact', '${name}', '{"name":"${name}","sections":[],"categories":{}}', '${uid}') returning id`;
const awards = () => rows(`select profile_id, number, draft_id from public.badge_awards where badge_key = 'founding-builder' order by number`);

// Founding Builder ---------------------------------------------------------------------------------
let got = await awards();
check(got.length === 2 && got[0].profile_id === OLD2 && got[0].number === 1 && got[1].profile_id === OLD1 && got[1].number === 2,
  'past Builders are numbered by their first change in the app', got);
check(!got.some((x) => x.profile_id === FOUNDER), 'the Founder isn’t numbered');
check((await inbox(OLD1, 'badge_new')).length === 0 && (await inbox(OLD2, 'badge_new')).length === 0, 'filling in past Builders sends no news');

const d1 = (await one(A, draft(A, 'Myrmidon'))).id;
await asUser(MOD, `select public.ship_draft('${d1}')`);
got = await awards();
check(got.length === 3 && got[2].profile_id === A && got[2].number === 3 && got[2].draft_id === d1, 'a first change in the app makes the next Founding Builder', got);
const news = await inbox(A, 'badge_new');
check(news.length === 1 && news[0].payload.badge === 'founding-builder' && news[0].payload.number === 3 && news[0].payload.of === 100,
  'and tells them their number', news.map((x) => x.payload));
const live = await inbox(A, 'draft_published');
check(live.length === 1 && live[0].payload.fresh === true, '“Your fix is live” says when the entry is new', live.map((x) => x.payload));

const d2 = (await one(A, draft(A, 'Thief'))).id;
await asUser(MOD, `select public.ship_draft('${d2}')`);
check((await awards()).length === 3 && (await inbox(A, 'badge_new')).length === 1, 'a second change doesn’t give a second number');

// An edit to an entry that's there isn't new.
const card = (await rows(`select card_id, (select revision_id from public.card_pointers p where p.card_id = d.card_id and channel = 'stable') as rev from public.drafts d where id = '${d1}'`))[0];
const d3 = (await one(B, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, card_id, base_revision_id)
  values ('fw', 'classes', 'fact', 'Myrmidon fix', '{"name":"Myrmidon","sections":[],"categories":{}}', '${B}', '${card.card_id}', ${card.rev}) returning id`)).id;
await asUser(MOD, `select public.ship_draft('${d3}')`);
const fix = await inbox(B, 'draft_published');
check(fix.length === 1 && fix[0].payload.fresh === undefined, 'a fix to an entry that’s there isn’t marked new', fix.map((x) => x.payload));
check((await awards()).some((x) => x.profile_id === B && x.number === 4), 'fixing someone’s entry counts too');

// The cap: with the badge full, nobody else gets one.
await db.exec(`update public.badges set max_awards = 4 where key = 'founding-builder'`);
const d4 = (await one(C, draft(C, 'Lord'))).id;
await asUser(MOD, `select public.ship_draft('${d4}')`);
check((await awards()).length === 4 && (await inbox(C, 'badge_new')).length === 0, 'once all the numbers are taken, no more are given');
check((await rows(`select status from public.drafts where id = '${d4}'`))[0].status === 'stable', 'and the Draft still publishes');
await db.exec(`update public.badges set max_awards = 100 where key = 'founding-builder'`);

// A badge outside its window isn't given.
await db.exec(`insert into public.badges (key, name, note, game_id, starts_at, ends_at) values ('launch-crew-fw', 'Launch Crew', 'Built in the first two weeks.', 'fw', now() - interval '30 days', now() - interval '16 days')`);
check((await rows(`select public.award_badge('launch-crew-fw', '${A}') as n`))[0].n === null, 'an event badge isn’t given after its window');
await db.exec(`update public.badges set ends_at = now() + interval '1 day' where key = 'launch-crew-fw'`);
check((await rows(`select public.award_badge('launch-crew-fw', '${A}') as n`))[0].n === 0, 'an unnumbered badge is given inside its window (no number)');
check((await rows(`select public.award_badge('launch-crew-fw', '${A}') as n`))[0].n === null, 'and only once');

// Market Day thanks ---------------------------------------------------------------------------------
// Last week: Ana two changes, Ben one. Dates are set in the past week's window (Monday 04:00 UTC to Monday 04:00 UTC).
const week = (await rows(`select ((date_trunc('week', now() at time zone 'UTC') + interval '4 hours') at time zone 'UTC') as fin`))[0].fin;
const fin = new Date(week) > new Date() ? `'${new Date(new Date(week).getTime() - 7 * 864e5).toISOString()}'::timestamptz` : `'${new Date(week).toISOString()}'::timestamptz`;
await db.exec(`delete from public.market_day_builders;
  update public.drafts set decided_at = ${fin} - interval '2 days' where id in ('${d1}', '${d2}');
  update public.drafts set decided_at = ${fin} - interval '1 day' where id = '${d3}';
  update public.drafts set decided_at = ${fin} - interval '10 days' where id = '${d4}';`);
await db.query(`select public.market_day_thanks(now(), false)`);
let thanks = await rows(`select profile_id, changes, place, market_day::text as day, extract(dow from market_day) as dow from public.market_day_builders order by place`);
check(thanks.length === 2 && thanks[0].profile_id === A && thanks[0].changes === 2 && thanks[0].place === 1 && thanks[1].profile_id === B,
  'a week’s builders are kept with their changes, most first', thanks);
check(thanks.every((x) => Number(x.dow) === 0), 'the week is named by its Market Day, a Sunday', thanks.map((x) => x.day));
check(!thanks.some((x) => x.profile_id === C), 'changes from an earlier week aren’t counted');
await db.exec(`update public.drafts set decided_at = ${fin} - interval '3 days' where id = '${d4}'`);
await db.query(`select public.market_day_thanks(now(), false)`);
thanks = await rows(`select * from public.market_day_builders`);
check(thanks.length === 2, 'a week already kept is left alone, so it’s posted once');
check((await rows(`select public.market_day_post('fw', current_date) as n`))[0].n === 0, 'without Discord connected, nothing is posted');

// Discord's new kind -----------------------------------------------------------------------------
await db.exec(`insert into public.discord_hooks (game_id, url, last4) values ('fw', 'https://discord.com/api/webhooks/1/x', 'abcd')`);
check((await rows(`select kinds from public.discord_hooks where game_id = 'fw'`))[0].kinds.includes('spotlight'), 'a newly connected channel gets Market Day thanks by default');
await asUser(MOD, `select public.set_discord_kinds('fw', '{published}')`);
await asUser(MOD, `select public.set_discord_kinds('fw', '{published,spotlight}')`);
check((await rows(`select kinds from public.discord_hooks where game_id = 'fw'`))[0].kinds.join() === 'published,spotlight', 'moderators can tick and untick it');
try { await asUser(MOD, `select public.set_discord_kinds('fw', '{everything}')`); bad('an unknown kind was accepted'); }
catch { ok('an unknown kind is turned away'); }

// Creator notes ------------------------------------------------------------------------------------
const CH = 'https://www.youtube.com/@somecreator';
await asUser(MOD, `insert into public.creator_notes (game_id, channel) values ('fw', '${CH}')`);
check((await asUser(MOD, `select * from public.creator_notes`)).rows.length === 1, 'a moderator marks a creator as thanked');
check((await asUser(A, `select * from public.creator_notes`)).rows.length === 0, 'players don’t see the notes');
try { await asUser(A, `insert into public.creator_notes (game_id, channel) values ('fw', 'https://www.youtube.com/@other')`); bad('a player marked a creator'); }
catch { ok('players can’t mark creators'); }
try { await asUser(MOD, `insert into public.creator_notes (game_id, channel) values ('fw', 'https://evil.example/x')`); bad('a non-YouTube address was accepted'); }
catch { ok('only YouTube channel addresses are kept'); }
await asUser(MOD, `delete from public.creator_notes where channel = '${CH}'`);
check((await rows(`select * from public.creator_notes`)).length === 0, 'and can take it back');

// The credits page's address ------------------------------------------------------------------------
const keys = (await rows(`select public.key_from('Credits', 'new-page') as page, public.key_from('Credits', 'new-block') as block, public.key_from('Bosses', 'new-page') as other, public.key_from('!', 'new-page') as empty`))[0];
check(keys.page === 'credits-page' && keys.block === 'credits' && keys.other === 'bosses' && keys.empty === 'new-page',
  'a Page called Credits doesn’t take the credits page’s address; other keys are unchanged', keys);

// Who can do what --------------------------------------------------------------------------------
try { await asUser(A, `insert into public.badge_awards (badge_key, profile_id, number) values ('founding-builder', '${A}', 99)`); bad('a player awarded themselves a badge'); }
catch { ok('players can’t award themselves badges'); }
try { await asUser(A, `select public.award_badge('founding-builder', '${C}')`); bad('a player called award_badge'); }
catch { ok('players can’t call award_badge'); }
try { await asUser(A, `select public.market_day_thanks()`); bad('a player ran the weekly thanks'); }
catch { ok('players can’t run the weekly thanks'); }
try { await asUser(A, `insert into public.market_day_builders (game_id, market_day, profile_id, changes, place) values ('fw', current_date, '${A}', 99, 1)`); bad('a player thanked themselves'); }
catch { ok('players can’t write Market Day thanks'); }
check((await asUser(B, `select * from public.badge_awards`)).rows.length >= 4, 'everyone can read badges');
check((await asUser(B, `select * from public.market_day_builders`)).rows.length === 2, 'everyone can read Market Day thanks');
