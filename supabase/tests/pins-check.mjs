// Checks 20261231400000_pins_and_saves.sql (Build 40): who may pin (moderators, and a game's top 5 builders with 10 things
// live), three pins a forum whoever asks and however, what a hidden post does to its pin, and that saves are yours alone.
// Usage: node supabase/tests/pins-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_pins_and_saves')), starters = files.find((f) => f.includes('_starter_threads'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8');
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, instance_id uuid, aud text, role text, email text, encrypted_password text,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text, raw_app_meta_data jsonb,
    raw_user_meta_data jsonb default '{}', banned_until timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const [FOUNDER, MOD, VIL, P1, P2, NEW, B1, B2, B3, B4, B5, B6, B7] = Array.from({ length: 13 }, (_, i) => id(i + 1));
const seed = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
for (const u of [FOUNDER, MOD, VIL, P1, P2, NEW, B1, B2, B3, B4, B5, B6, B7]) await db.exec(`insert into auth.users (id) values ('${u}')`);
await db.exec(`delete from public.games;
  update public.profiles set is_founder = true where id = '${FOUNDER}';
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'fw'), ('${VIL}', null);`);
// As it is on the live site: the starters are pinned first, then this file, twice.
await run(starters);
const q = async (text) => (await db.query(text)).rows;
const before = (await q('select message_id from public.pinned_posts order by 1')).map((r) => Number(r.message_id));
await run(mine); await run(mine);
const readout = (await q(read(mine).split('-- 5. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

async function as(who, text) {
  await db.exec(`set role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
async function refused(who, text, m, why) { try { await as(who, text); is(false, m + ': allowed'); } catch (e) { is(e.message.includes(why), m, e.message); } }
const NO = 'permission denied', ONLY = 'Only moderators';
const post = async (who, scope = 'game', topic = 'story', game = 'fw') => Number((await as(who, `insert into public.chat_messages (scope, game_id, author_id, body, topic_id)
  select '${scope}', ${scope === 'game' ? `'${game}'` : 'null'}, '${who}', 'A post', id from public.chat_topics where scope = '${scope}' and key = '${topic}' and game_id is null returning id`))[0].id);
const reply = async (who, p) => Number((await as(who, `insert into public.chat_messages (scope, game_id, author_id, body, thread_key) values ('game', 'fw', '${who}', 'A reply', 'post:${p}') returning id`))[0].id);
const pins = async (game = 'fw', who = null) => (await as(who, `select message_id from public.pinned_posts where game_id is not distinct from ${game ? `'${game}'` : 'null'} order by created_at desc, message_id`)).map((r) => Number(r.message_id));
const pin = (who, p, on = true, swap = null) => as(who, `select public.pin_post(${p}, ${on}, ${swap})`);
const may = async (who, scope = 'game', game = 'fw') => (await as(who, `select public.can_pin('${scope}', ${game ? `'${game}'` : 'null'}) as x`))[0].x;

// 1. The starters, and three at most -----------------------------------------------------------------------------------------
is(before.length === 3 && [...await pins()].sort((a, b) => a - b).join() === before.join(), 'the three starters stay pinned, and a visitor sees them', await pins());
const [a, b, c, d] = [await post(P1), await post(P1), await post(P2), await post(P2)];
await refused(MOD, `select public.pin_post(${a})`, 'a fourth pin asks which to replace', 'Pick one to replace');
await pin(MOD, a, true, before[0]);
is((await pins()).length === 3 && (await pins())[0] === a && !(await pins()).includes(before[0]), 'replacing one keeps it at three, the new one on top', await pins());
await refused(MOD, `select public.pin_post(${b}, true, ${before[0]})`, 'replacing one that is no longer pinned makes no room', 'Pick one to replace');
await refused(MOD, `select public.pin_post(${b}, true, ${d})`, 'nor does naming a post that never was', 'Pick one to replace');
await pin(MOD, a);
is((await pins()).length === 3, 'pinning what is pinned changes nothing');
await run(starters); await run(mine);
is((await pins()).length === 3 && !(await pins()).includes(before[0]), 'rerunning the starters brings no unpinned one back', await pins());
await pin(MOD, a, false);
is((await pins()).length === 2, 'and it comes off');
await pin(MOD, before[0]);
is((await pins()).includes(before[0]), 'a starter can go back up');

// 2. Who may pin ---------------------------------------------------------------------------------------------------------------
await as(NEW, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`);
const own = (await q(`select game_id from public.moderators where profile_id = '${NEW}'`))[0].game_id;
is(await may(MOD) && await may(VIL) && await may(FOUNDER), 'the game\'s moderator, a Village moderator and the Founder may');
is(!(await may(P1)) && !(await may(NEW)), 'a player and another game\'s starter may not');
is(await may(NEW, 'game', own), 'a starter may in their own game');
is(!(await may(MOD, 'site', null)) && !(await may(MOD, 'talk', null)) && await may(VIL, 'site', null) && await may(FOUNDER, 'talk', null), 'outside a game, only Village moderators and the Founder');
is(!(await may(VIL, 'game', null)) && !(await may(VIL, 'game', 'nope')) && !(await may(VIL, 'moon', null)), 'nobody pins in a place that isn\'t there');
await refused(null, `select public.can_pin('game', 'fw')`, 'a visitor cannot ask', NO);
await refused(null, `select public.pin_post(${b})`, 'nor pin', NO);
for (const [who, name] of [[P1, 'the post\'s own author'], [NEW, "a new game's starter"]]) {
  await refused(who, `select public.pin_post(${a})`, `${name} can't pin it`, ONLY);
  await refused(who, `select public.pin_post(${before[0]}, false)`, `...or unpin one`, ONLY);
}
// Things live, written straight in: `n` entries each, added by a published Draft.
let slug = 0;
const build = async (who, n) => {
  await db.exec(`do $$ declare dr uuid; ca uuid; re bigint; begin
    for i in 1..${n} loop
      insert into public.cards (game_id, block_key, slug) values ('fw', 'units', 'e${++slug}-' || i) returning id into ca;
      insert into public.drafts (game_id, block_key, card_id, kind, title, content, author_id, status, decided_at)
        values ('fw', 'units', ca, 'fact', 'E', '{"name":"E"}', '${who}', 'stable', now()) returning id into dr;
      insert into public.card_revisions (card_id, draft_id, content, summary) values (ca, dr, '{"name":"E"}', 'new') returning id into re;
      insert into public.card_pointers (card_id, channel, revision_id) values (ca, 'stable', re) on conflict do nothing;
    end loop; end $$`);
};
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('fw', 'units', 'Units', 'Units', 'Users', 'berry', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'units', 'Units', 'units', 'characters')`);
await build(B1, 9);
is(!(await may(B1)), 'the top builder with 9 things live may not');
await build(B1, 1);
is(await may(B1), 'with 10 they may');
is(!(await may(B1, 'game', own)) && !(await may(B1, 'site', null)), 'but only in that game');
for (const [i, who] of [B2, B3, B4, B5, B6].entries()) await build(who, 20 - i);
is(await may(B2) && await may(B6) && !(await may(B1)), 'five others with more, and they are sixth: no longer');
await build(B1, 6);
is(await may(B1) && await may(B6), 'level with the fifth, both may');
await pin(B2, b, true, before[1]);
is((await pins()).includes(b) && (await pins()).length === 3, 'a top builder pins, three still the most');

// 3. What can be pinned, and what takes a pin away --------------------------------------------------------------------------
const r1 = await reply(P2, b);
await refused(MOD, `select public.pin_post(${r1})`, 'a reply can\'t be pinned', "isn't here");
await refused(MOD, `select public.pin_post(999999)`, 'nor a post that never was', "isn't here");
await pin(MOD, c, true, b); await as(MOD, `select public.mute_villager('${P2}', 'fw', 1, 'Testing it')`);
await as(P2, `select public.remove_message(${c})`);
is(!(await pins()).includes(c) && (await pins()).length === 2, 'someone muted can still take down their pinned post, and its place is free', await pins());
await refused(MOD, `select public.pin_post(${c})`, 'what was taken down can\'t be pinned', "isn't here");
await pin(MOD, a);
await as(MOD, `update public.chat_messages set removed_at = now() where id = ${a}`);
await pin(MOD, d);
await as(MOD, `update public.chat_messages set removed_at = null where id = ${a}`);
is((await pins()).length === 3 && !(await pins()).includes(a), 'a hidden post brought back is not a fourth pin', await pins());
await as(VIL, `select public.mute_villager('${B2}', 'fw', 1, 'Testing it')`);
await refused(B2, `select public.pin_post(${a}, true, ${d})`, 'someone muted in the game can\'t pin', "You're muted");
is((await pins()).includes(d), 'and nothing came down in trying');
await db.exec(`insert into public.write_log (who, kind) select '${B3}', 'pin' from generate_series(1, 30)`);
await refused(B3, `select public.pin_post(${a}, true, ${d})`, '30 pins an hour at most', 'Slow down');
const idea = await post(P1, 'site', 'ideas');
await refused(MOD, `select public.pin_post(${idea})`, 'a game\'s moderator can\'t pin in the site forum', ONLY);
await pin(VIL, idea);
is((await pins(null)).join() === String(idea) && (await pins()).length === 3, 'each forum has its own three');
// A game with three of its own gets its starters unpinned.
for (let i = 0; i < 3; i++) await pin(NEW, await post(NEW, 'game', 'help', own));
await db.exec(`update public.games set status = 'live' where id = '${own}'`); await run(starters); await run(mine);
is((await pins(own)).length === 3 && (await q(`select 1 from public.pinned_posts where game_id = '${own}' and key is not null`)).length === 3, 'late starters don\'t push a game past three', await pins(own));

// 4. Saves are yours alone -----------------------------------------------------------------------------------------------------
const save = (who, m, on = true) => as(who, `select public.save_message(${m}, ${on})`);
const saves = async (who) => (await as(who, `select message_id from public.chat_saves order by created_at desc`)).map((r) => Number(r.message_id));
await save(P1, r1); await save(P1, a); await save(P1, a);
is((await saves(P1)).join() === `${a},${r1}`, 'a post and a reply saved once each, newest first', await saves(P1));
for (const [who, name] of [[P2, 'another player'], [MOD, 'a moderator'], [VIL, 'a Village moderator'], [FOUNDER, 'the Founder'], [NEW, "a new game's starter"]]) is((await saves(who)).length === 0, `${name} sees none of them`);
await refused(null, `select * from public.chat_saves`, 'a visitor reads none', NO);
await refused(null, `select public.save_message(${a})`, 'nor saves', NO);
await save(P2, a, false);
is((await saves(P1)).length === 2, 'taking yours off leaves theirs');
await save(P1, a, false);
is((await saves(P1)).join() === String(r1), 'a second tap takes it off');
await refused(P1, `select public.save_message(${c})`, 'a message taken down can\'t be saved', "isn't here");
await as(MOD, `update public.chat_messages set removed_at = now() where id = ${r1}`);
is((await as(P1, `select s.message_id from public.chat_saves s join public.chat_messages m on m.id = s.message_id`)).length === 0, 'one hidden later doesn\'t show its words');
await save(P1, r1, false);
is((await saves(P1)).length === 0, 'and can still be taken off');
await db.exec(`insert into public.write_log (who, kind) select '${B4}', 'chat_save' from generate_series(1, 120)`);
await refused(B4, `select public.save_message(${a})`, '120 an hour at most', 'Slow down');
await db.exec(`alter table public.chat_messages disable trigger user;
  insert into public.chat_messages (scope, game_id, author_id, body) select 'game', 'fw', '${B7}', 'x' from generate_series(1, 1000);
  alter table public.chat_messages enable trigger user;
  insert into public.chat_saves (profile_id, message_id) select '${B5}', id from public.chat_messages where author_id = '${B7}'`);
await refused(B5, `select public.save_message(${a})`, '1000 saved at most', '1000 saved');

// 5. The tables themselves -------------------------------------------------------------------------------------------------
for (const [who, name] of [[null, 'a visitor'], [P1, 'a stranger'], [NEW, "a new game's starter"], [MOD, 'a moderator']]) {
  await refused(who, `insert into public.pinned_posts (message_id) values (${a})`, `${name} can't write a pin directly`, NO);
  await refused(who, `update public.pinned_posts set unpinned_at = null`, '...or change one', NO);
  await refused(who, `delete from public.pinned_posts`, '...or delete one', NO);
  await refused(who, `select pinned_by from public.pinned_posts`, '...or see who pinned', NO);
  await refused(who, `insert into public.chat_saves (profile_id, message_id) values ('${who ?? P1}', ${a})`, '...or write a save', NO);
  await refused(who, `delete from public.chat_saves`, '...or delete one', NO);
}

// 6. Seed ----------------------------------------------------------------------------------------------------------------------
const at = new Date().toISOString();
const snap = async () => JSON.stringify([await q('select * from public.pinned_posts order by 1'), await q('select * from public.chat_saves order by 1, 2')]);
const was = await snap();
await as('service', `select public.seed_add('${JSON.stringify({ accounts: [{ id: seed(1), username: 'seed_1', name: 'Seed', at }],
  messages: [{ key: 's', author: seed(1), scope: 'game', game: 'fw', topic: 'story', body: 'Made up', at }], reactions: [] })}')`);
const made = Number((await q(`select id from public.chat_messages where body = 'Made up'`))[0].id);
await refused(VIL, `select public.pin_post(${made}, true, ${d})`, 'a made-up post takes none of the pins', 'made-up post');
await refused(P1, `select public.save_message(${made})`, 'a player can\'t save what they can\'t see', "isn't here");
await save(VIL, made);
is((await saves(VIL)).join() === String(made), 'staff can save a made-up message');
await as('service', 'select public.seed_remove()');
is(await snap() === was, 'seed:remove takes that save away and leaves every real pin and save as it was');
