// Checks 20261231200000_answers_and_votes.sql (Build 39): "This helped" and Agree/Disagree (one vote per person per message, the
// split hidden until you've voted or 5 have), best answers (the asker or a moderator only), what counts as credit, and that
// seed votes go in only through the seed script and all come out. Same stubs as seed-check.mjs.
// Usage: node supabase/tests/answers-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_answers_and_votes'));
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
for (const f of files) {
  const text = readFileSync(join(process.argv[2], f), 'utf8');
  try { await db.exec(text); if (f === mine) await db.exec(text); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const q = async (text) => (await db.query(text)).rows;
const readout = (await q(readFileSync(join(process.argv[2], mine), 'utf8').split('-- 9. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

// ASK asks, ANN answers, P1 to P6 vote, MOD moderates the game, VIL the whole village, NEW starts a game of their own.
const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const [ASK, ANN, P1, P2, P3, P4, P5, P6, MOD, VIL, NEW] = Array.from({ length: 11 }, (_, i) => id(i + 1));
const seed = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
for (const u of [ASK, ANN, P1, P2, P3, P4, P5, P6, MOD, VIL, NEW]) await db.exec(`insert into auth.users (id) values ('${u}')`);
await db.exec(`
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'fw'), ('${VIL}', null);
`);
async function as(who, text) {
  await db.exec(`set role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
async function refused(who, text, m, why) { try { await as(who, text); is(false, m + ': allowed'); } catch (e) { is(e.message.includes(why), m, e.message); } }
const NO = 'permission denied';
const post = async (who, scope, topic, game = 'fw') => Number((await as(who, `insert into public.chat_messages (scope, game_id, author_id, body, topic_id)
  select '${scope}', ${scope === 'game' ? `'${game}'` : 'null'}, '${who}', 'A post', id from public.chat_topics where scope = '${scope}' and key = '${topic}' returning id`))[0].id);
const reply = async (who, p, scope = 'game') => Number((await as(who, `insert into public.chat_messages (scope, game_id, author_id, body, thread_key)
  values ('${scope}', ${scope === 'game' ? `'fw'` : 'null'}, '${who}', 'A reply', 'post:${p}') returning id`))[0].id);
const vote = async (who, m, v) => (await as(who, `select * from public.vote_chat(${m}, ${v})`))[0];
const counts = async (who, m) => (await as(who, `select * from public.chat_vote_counts(array[${m}]::bigint[])`))[0];
const credit = async (who) => (await as(null, `select * from public.builder_credit('fw', '${who}')`))[0]?.helpful ?? 0;

// 1. This helped ----------------------------------------------------------------------------------------------------------
const help = await post(ASK, 'game', 'help'), a1 = await reply(ANN, help), a2 = await reply(P1, help), own = await reply(ASK, help);
const once = await vote(P1, a1, 1), twice = await vote(P1, a1, 1);
is(once.helped === 1 && once.mine === 1 && twice.helped === 1, 'one tap counts once, however often it is sent', twice);
is((await vote(ASK, a1, 1)).helped === 2 && (await counts(null, a1)).helped === 2 && (await counts(null, a1)).mine === null, 'the count grows, and a visitor sees it');
is(await vote(ASK, a1, 'null').then((r) => r.helped) === 1 && (await counts(ASK, a1)).mine === null, 'a second tap takes it back');
await refused(P2, `select * from public.vote_chat(${a1}, -1)`, 'nobody can vote a reply down', "can't be voted down");
await refused(ANN, `select * from public.vote_chat(${a1}, 1)`, 'nor say their own reply helped', 'Someone else');
await refused(P2, `select * from public.vote_chat(${help}, 1)`, 'the question itself has no votes', "isn't one to agree");
await refused(null, `select * from public.vote_chat(${a1}, 1)`, 'a visitor cannot vote', NO);
await refused(P2, `select * from public.vote_chat(${a1}, 5)`, 'a vote is worth one', "isn't a vote");
await refused(P2, `select * from public.vote_chat(999999, 1)`, 'nor on a message that never was', "isn't here");

// 2. Agree and Disagree ------------------------------------------------------------------------------------------------------
for (const [scope, topic] of [['game', 'story'], ['game', 'builds'], ['site', 'ideas'], ['talk', 'blocks'], ['talk', 'ideas']]) {
  is((await vote(P1, await post(ASK, scope, topic), 1)).agree === 1, `${scope}/${topic} posts can be agreed with`);
}
for (const [scope, topic] of [['site', 'general'], ['talk', 'bugs']]) {
  await refused(P1, `select * from public.vote_chat(${await post(ASK, scope, topic)}, 1)`, `${scope}/${topic} posts can't`, "isn't one to agree");
}
const idea = await post(ASK, 'talk', 'blocks'), under = await reply(ANN, idea, 'talk');
await refused(P1, `select * from public.vote_chat(${under}, 1)`, 'nor can replies in them', 'Only replies in a Help post');
await vote(P1, idea, 1); await vote(P2, idea, 1); await vote(P3, idea, -1);
let c = await counts(P5, idea);
is(c.agree === null && c.disagree === null && c.votes === 3 && c.mine === null, 'before 5 votes, someone who has not voted sees no split', c);
c = await counts(P1, idea);
is(c.agree === 2 && c.disagree === 1 && c.mine === 1, 'someone who has voted does', c);
c = await vote(P1, idea, -1);
is(c.agree === 1 && c.disagree === 2 && c.votes === 3, 'changing sides is still one vote', c);
await vote(P4, idea, 1);
is((await counts(null, idea)).agree === null, 'at 4 it is still hidden from a visitor');
await vote(P5, idea, 1);
c = await counts(null, idea);
is(c.agree === 3 && c.disagree === 2, 'at 5 everyone sees it', c);
is((await vote(P5, idea, 'null')).agree === null, 'and taking yours back hides it again');

// 3. The table itself ----------------------------------------------------------------------------------------------------
await as(NEW, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`);
is((await as(P2, `select * from public.chat_votes`)).every((r) => r.profile_id === P2), 'you read only your own votes');
await refused(null, `select * from public.chat_votes`, 'a visitor reads none', NO);
for (const [who, name] of [[null, 'a visitor'], [P6, 'a stranger'], [NEW, "a new game's starter"], [MOD, 'a moderator']]) {
  await refused(who, `insert into public.chat_votes (message_id, profile_id, value) values (${idea}, '${who ?? P6}', 1)`, `${name} can't write a vote directly`, NO);
  await refused(who, `update public.chat_votes set value = -1`, `...or change one`, NO);
  await refused(who, `delete from public.chat_votes`, `...or delete one`, NO);
  await refused(who, `insert into public.chat_answers (post_id, message_id) values (${help}, ${a1})`, `...or a best answer`, NO);
  await refused(who, `update public.chat_answers set message_id = ${a2}`, `...or change one`, NO);
  await refused(who, `delete from public.chat_answers`, `...or delete one`, NO);
}

// 4. The best answer ------------------------------------------------------------------------------------------------------
const best = async (who = null) => (await as(who, `select post_id, message_id from public.chat_answers where post_id = ${help}`)).map((r) => Number(r.message_id)).join();
const mark = (who, m, on = true) => as(who, `select public.mark_best_answer(${m}, ${on})`);
for (const [who, name] of [[P2, 'a stranger'], [ANN, 'the answerer'], [NEW, "another game's starter"]]) {
  await refused(who, `select public.mark_best_answer(${a1})`, `${name} can't mark it`, 'Only the person who asked');
}
await refused(null, `select public.mark_best_answer(${a1})`, 'nor a visitor', NO);
await mark(ASK, a1);
is(await best() === String(a1), 'the asker marks it, and everyone sees which');
await mark(MOD, a2);
is(await best() === String(a2), "the game's moderator moves it: there is only ever one");
await mark(MOD, a1, false);
is(await best() === String(a2), "taking it off another reply leaves it");
await mark(VIL, a2, false);
is(await best() === '', 'a Village moderator takes it off');
await refused(ASK, `select public.mark_best_answer(${help})`, 'the question is not its own answer', "isn't here");
await refused(ASK, `select public.mark_best_answer(${under})`, 'an opinion post has none', 'Only a Help post');
await refused(null, `select marked_by from public.chat_answers`, 'who marked it is not shown', NO);

// 5. Credit ----------------------------------------------------------------------------------------------------------------
is(await credit(ANN) === 1, 'a reply that helped is one helpful answer');
await vote(P2, a1, 1); await vote(P3, a1, 1); await mark(ASK, a1);
is(await credit(ANN) === 1, 'more taps and the best answer keep it at one', await credit(ANN));
await vote(P2, own, 1); await mark(ASK, own);
is(await credit(ASK) === 0, 'your answer to your own question is no credit');
const m1 = await reply(MOD, help); await mark(MOD, m1);
is(await credit(MOD) === 0, 'nor is a moderator marking their own reply');
await mark(ASK, m1, false); await mark(ASK, m1);
is(await credit(MOD) === 1, 'but the asker marking it is');
await mark(ASK, a1);
await as(ANN, `select public.remove_message(${a1})`);
is(await credit(ANN) === 0 && await best() === '' && await best(MOD) === '', 'a removed reply earns nothing and is nobody\'s best answer');
await refused(P4, `select * from public.vote_chat(${a1}, 1)`, 'and takes no more votes', "isn't here");
is((await vote(P2, a1, 'null')) === undefined, 'though a vote on it can be taken back');

// 6. Limits and mutes -------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.write_log (who, kind) select '${P6}', 'chat_vote' from generate_series(1, 120)`);
await refused(P6, `select * from public.vote_chat(${idea}, 1)`, '120 votes an hour at most', 'Slow down');
await as(MOD, `select public.mute_villager('${P4}', 'fw', 1, 'Testing it')`);
await refused(P4, `select * from public.vote_chat(${a2}, 1)`, "someone muted in the game can't vote there", "You're muted");
is((await vote(P4, idea, -1)).mine === -1, 'but can outside it');
await as(VIL, `select public.mute_villager('${ASK}', null, 1, 'Testing it')`);
await refused(ASK, `select public.mark_best_answer(${a2})`, "someone muted everywhere can't mark an answer", "You're muted");

// 7. Seed --------------------------------------------------------------------------------------------------------------------
const at = new Date().toISOString();
const say = (key, author, more) => ({ key, author: seed(author), scope: 'game', game: 'fw', body: key, at, ...more });
const data = {
  accounts: [1, 2, 3].map((n) => ({ id: seed(n), username: `seed_${n}`, name: `Seed ${n}`, at })),
  messages: [say('h', 1, { topic: 'help' }), say('r', 2, { thread: '@h' }), say('s', 1, { topic: 'story' })],
  reactions: [], votes: [{ key: 'r', profile: seed(1), value: 1, at }, { key: 's', profile: seed(2), value: 1, at }, { key: 's', profile: seed(3), value: -1, at }],
  answers: [{ key: 'r', at }],
};
const add = async (d) => (await as('service', `select public.seed_add('${JSON.stringify(d)}') as r`))[0].r;
const snap = async () => JSON.stringify([await q(`select * from public.chat_votes order by 1, 2`), await q(`select * from public.chat_answers order by 1`)]);
const before = await snap();
await refused('service', `select public.seed_add('${JSON.stringify({ ...data, votes: [{ key: 'r', profile: P1, value: 1, at }] })}')`, 'the seed script votes only as seed accounts', 'Only seed accounts');
let s = (await add(data)).after;
is(s['helped and agree votes'].seed === 3 && s['best answers'].seed === 1, 'the seed script adds votes and a best answer', s);
is((await q(`select count(*)::int as n from public.chat_votes where seed`))[0].n === 3, 'its votes are marked seed');
await refused(seed(1), `select * from public.vote_chat(${idea}, 1)`, 'a seed account cannot vote any other way', 'only through the seed script');
const sr = Number((await q(`select id from public.chat_messages where body = 'r'`))[0].id);
is((await as(null, `select post_id from public.chat_answers where message_id = ${sr}`)).length === 0 && (await as(VIL, `select post_id from public.chat_answers where message_id = ${sr}`)).length === 1, 'only staff see its best answer');
await vote(VIL, sr, 1);
is(await credit(seed(2)) === 0, 'seed villagers never get credit, even from a real tap');
s = (await as('service', `select public.seed_remove() as r`))[0].r.after;
is(s['helped and agree votes'].seed === 0 && s['best answers'].seed === 0 && await snap() === before, 'seed:remove clears them, and every real vote is as it was', s);
