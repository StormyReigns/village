// Checks the four files from the 2026-12-24 review (20261230000000_moderator_limits, 20261230100000_mutes,
// 20261230200000_account_checks, 20261230300000_private_votes), each tried straight at the tables the way a browser could:
// as a visitor, a stranger, someone who just started a game, a game's moderator and a Village-wide moderator.
// Usage: node supabase/tests/review-fixes-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const mine = ['_moderator_limits', '_mutes', '_account_checks', '_private_votes'].map((n) => files.find((f) => f.endsWith(n + '.sql')));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role supabase_auth_admin nologin;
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
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine[0])) await run(f);

// A and B are players; S starts a game; M moderates Fortune's Weave; V is Village-wide; F is the Founder.
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, S, M, V, F] = [1, 2, 3, 4, 5, 6].map(id);
await db.exec(`
  insert into auth.users (id) values ${[A, B, S, M, V, F].map((x) => `('${x}')`)};
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw'), ('${V}', null);
  update public.profiles set is_founder = true, username = 'stormy', display_name = 'Stormy' where id = '${F}';
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
async function refused(who, text, m, why = /permission denied|row-level security/) { try { await as(who, text); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } }
async function works(who, text, m) { try { const r = await as(who, text); is(true, m); return r; } catch (e) { is(false, m, e.message); return []; } }
let n = 0;
const say = async (who, game = 'zed') => (await as(who, `insert into public.chat_messages (game_id, author_id, body) values ('${game}', '${who}', 'Words ${++n}') returning id`))[0].id;
const draft = async (who, game = 'fw') => (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status) values ('${game}', 'x', 'fact', 'T${++n}', '{"name":"T"}', '${who}', 'open') returning id`))[0].id;
const hide = (who, m) => as(who, `update public.chat_messages set removed_at = now(), removed_by = '${who}' where id = ${m}`);
const back = (m) => `update public.chat_messages set removed_at = null, removed_by = null where id = ${m}`;
await as(S, `select public.start_game('Zed Quest', 'Zed', 'PC', '2027-02-01'::date, 'RPG', 'fantasy')`);
const before = await draft(A);
await as(B, `insert into public.draft_votes (draft_id, voter_id, value) values ('${before}', '${B}', -1)`);

// Before: the holes are there.
const old = await say(A);
is((await as(S, `update public.chat_messages set body = 'I hate everyone' where id = ${old} returning id`)).length === 1, 'before: a game starter rewrites a player’s message');
is((await as(null, `select voter_id from public.draft_votes`)).length === 1, 'before: a visitor reads who voted');
const counts = JSON.stringify(await as(null, `select public.profile_counts('${B}') c`)), scores = JSON.stringify(await as(null, `select * from public.draft_scores`));

for (const f of mine) {
  await run(f);
  const last = (await run(f)).rows[0];
  is(Object.values(last).every((v) => v === true), `${f} runs twice and its readout is all true`, last);
}

console.log('Moderator limits');
const m1 = await say(A);
for (const set of [`body = 'x'`, `attachments = '[{"path":"x"}]'`, `author_id = '${B}'`, `poll = null`, `thread_key = 'post:1'`, `edited_at = null`]) await refused(S, `update public.chat_messages set ${set} where id = ${m1}`, `a starter can't set a message's ${set.split(' ')[0]}`);
await works(S, `update public.chat_messages set spoiler = true where id = ${m1}`, 'but marks a spoiler');
is((await as(A, `update public.chat_messages set spoiler = false where id = ${m1} returning id`)).length === 0, 'a stranger to the game’s staff changes nothing');
await refused(null, `update public.chat_messages set spoiler = false where id = ${m1}`, 'nor does a visitor');
await as(S, `update public.chat_messages set removed_at = '2000-01-01', removed_by = '${V}' where id = ${m1}`);
is((await q(`select removed_by = '${S}' and removed_at > now() - interval '1 minute' as ok from public.chat_messages where id = ${m1}`))[0].ok, 'hiding is signed with who did it and when, whatever was sent');
await works(S, back(m1), 'they bring back what they hid');
await hide(V, m1);
await refused(S, back(m1), 'not what a Village moderator hid', /Village moderator/);
await works(V, back(m1), 'a Village moderator can');
const m2 = await say(S);
await hide(V, m2);
await refused(S, back(m2), 'nor their own hidden message', /Village moderator/);
const m3 = await say(A);
await as(A, `select public.remove_message(${m3})`);
await refused(S, back(m3), 'what its author took away stays away', /author took/);
const m4 = await say(A);
await works(A, `select public.edit_message(${m4}, 'Better words')`, 'the author still edits their own message');
const qn = (await as(A, `insert into public.questions (game_id, body, asked_by) values ('zed', 'Where is it?', '${A}') returning id`))[0].id;
await refused(S, `update public.questions set body = 'x' where id = '${qn}'`, 'a starter can’t rewrite a question');
await refused(S, `update public.questions set asked_by = '${B}' where id = '${qn}'`, 'or who asked it');
await refused(S, `update public.questions set status = 'answered' where id = '${qn}'`, 'or mark it answered by hand');
await works(S, `update public.questions set status = 'removed' where id = '${qn}'`, 'but takes one down');
const m5 = await say(A, 'fw');
await hide(V, m5);
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title) values ('fw', 'x', 'people', 'characters', 'X');
  insert into public.cards (id, game_id, block_key, slug) values ('${id(0)}', 'fw', 'x', 't')`);
await as(B, `insert into public.reports (game_id, card_id, kind, body, reporter_id) values ('fw', '${id(0)}', 'not_quite', 'It is 5 not 4', '${B}')`);
const feed = async (who) => (await as(who, `select kind, who, title, detail, message_id from public.staff_feed() where game_id = 'fw' and kind in ('chat_hidden', 'report')`)).sort((x, y) => x.kind.localeCompare(y.kind));
const theirs = await feed(S), ours = await feed(M);
is(theirs.length === 2 && theirs[0].title === null && theirs[1].who === null && theirs[1].detail === null, 'another game’s starter sees that it happened, not the words or the reporter', theirs);
is(ours.length === 2 && /^Words/.test(ours[0].title) && ours[1].who === B && ours[1].detail === 'It is 5 not 4', 'that game’s moderator sees both', ours);

console.log('Muting');
const mute = (who, whom, g, days = 7, why = 'Insulting other players') => as(who, `select public.mute_villager('${whom}', ${g ? `'${g}'` : 'null'}, ${days}, '${why}') id`);
const cant = (who, whom, g, m, why, ...rest) => mute(who, whom, g, ...rest).then(() => is(false, m + ' (it went through)'), (e) => is(why.test(e.message), m, e.message));
const MUTED = /^You're muted/;
await cant(A, B, 'fw', 'a player can’t mute', /Only a moderator/);
await cant(null, B, 'fw', 'a visitor can’t either', /permission denied/);
await cant(S, B, 'fw', 'a starter can’t mute in someone else’s game', /Only a moderator/);
await cant(S, B, null, 'or everywhere', /Only a moderator/);
await cant(M, B, null, 'nor can a game’s moderator everywhere', /Only a moderator/);
await cant(S, V, 'zed', 'nobody mutes a Village moderator', /another moderator/);
await cant(V, F, null, 'or the Founder', /another moderator/);
await cant(S, S, 'zed', 'or themselves', /yourself/);
await cant(V, A, null, 'only the lengths offered', /Pick 1, 7/, 9999);
await cant(V, A, null, 'and a reason is needed', /Say why/, 7, ' ');
for (const s of [`select * from public.mutes`, `insert into public.mutes (profile_id, reason) values ('${B}', 'xxx')`, `update public.mutes set lifted_at = now()`, `delete from public.mutes`]) {
  await refused(S, s, `a starter can't ${s.split(' ')[0]} the mutes table`); await refused(null, s, `nor a visitor (${s.split(' ')[0]})`);
}
const d1 = await draft(B), d2 = await draft(B, 'oot'), mA = await say(A, 'fw'), mB = await say(B, 'fw');
const fwMute = (await mute(M, A, 'fw'))[0].id;
const sayIn = (g) => `insert into public.chat_messages (game_id, author_id, body) values ('${g}', '${A}', 'hi')`;
await refused(A, sayIn('fw'), 'muted in a game: can’t post there', /^You're muted in this game until .* Why: Insulting other players$/);
await works(A, sayIn('oot'), 'can still post in another');
await refused(A, `select public.edit_message(${mA}, 'Sneaky')`, 'can’t edit an old message into a new insult', MUTED);
await refused(A, `insert into public.chat_reactions (message_id, profile_id, emoji) values (${mB}, '${A}', '👍')`, 'can’t react', MUTED);
await refused(A, `insert into public.draft_votes (draft_id, voter_id, value) values ('${d1}', '${A}', 1)`, 'can’t vote there', MUTED);
await works(A, `insert into public.draft_votes (draft_id, voter_id, value) values ('${d2}', '${A}', 1)`, 'can vote in another game');
await refused(A, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status) values ('fw', 'x', 'fact', 'T', '{"name":"T"}', '${A}', 'open')`, 'can’t send a Draft', MUTED);
await refused(A, `insert into public.questions (game_id, body, asked_by) values ('fw', 'Where is it?', '${A}')`, 'can’t ask', MUTED);
await works(A, `select public.remove_message(${mA})`, 'can still take their own message away');
await works(A, `insert into public.flags (message_id, reason, reporter_id) values (${mB}, 'rude', '${A}')`, 'can still report');
await works(A, `update public.profiles set display_name = 'Ana' where id = '${A}'`, 'and a mute in one game leaves their name alone');
await refused(A, `select public.unmute_villager(${fwMute})`, 'can’t lift their own', /isn't yours/);
await refused(S, `select public.unmute_villager(${fwMute})`, 'another game’s starter can’t lift it', /isn't yours/);
const own = await as(A, `select * from public.villager_mutes('${A}')`);
is(own.length === 1 && own[0].by_name === null && own[0].can_lift === false, 'they see their mute, not who set it', own);
is((await as(S, `select * from public.villager_mutes('${A}')`)).length === 0 && (await as(M, `select * from public.villager_mutes('${A}')`)).length === 1, 'only that game’s moderators see it');
await works(M, `select public.unmute_villager(${fwMute})`, 'the moderator lifts it');
await works(A, sayIn('fw'), 'and they can post again');
const vFw = (await mute(V, A, 'fw'))[0].id;
await refused(M, `select public.unmute_villager(${vFw})`, 'a game’s moderator can’t lift one a Village moderator set', /Village moderator/);
await cant(M, A, 'fw', 'or replace it with a shorter one', /Village moderator/, 1);
await db.exec(`update public.mutes set until = now() - interval '1 minute' where id = ${vFw}`);
await works(A, sayIn('fw'), 'one that ran out is over');
const all = (await mute(V, A, null, null))[0].id;
await refused(A, sayIn('oot'), 'muted everywhere: can’t post in any game', /^You're muted in the village until a moderator lifts it/);
await refused(A, `insert into public.chat_messages (scope, author_id, body, topic_id) select 'talk', '${A}', 'hi', id from public.chat_topics where scope = 'talk' limit 1`, 'or the village’s forums', MUTED);
await refused(A, `update public.profiles set display_name = 'Rude name' where id = '${A}'`, 'or use their name to say it', MUTED);
await refused(A, `select public.start_game('Other Quest', 'Other', 'PC', '2027-02-01'::date, 'RPG', 'fantasy')`, 'or start a game', MUTED);
await works(F, `select public.unmute_villager(${all})`, 'the Founder can lift it');
is((await q(`select count(*)::int c from public.mutes`))[0].c === 3, 'every mute is kept');

console.log('Accounts');
const name = (who, v) => `update public.profiles set display_name = '${v}' where id = '${who}'`;
await refused(B, name(B, 'x'.repeat(41)), 'a name over 40 characters is refused', /1 to 40/);
await refused(B, `update public.profiles set display_name = repeat('x', 500000) where id = '${B}'`, 'and an enormous one', /1 to 40/);
await refused(B, name(B, ' \u200B '), 'and one of invisible characters', /1 to 40/);
for (const v of ['Village staff', 'M O D E R A T O R', 'Village', 'stormy', 'St\u200Bormy!']) await refused(B, name(B, v), `"${v}" is refused`, /pass for/);
await refused(B, `update public.profiles set username = 'village_admin' where id = '${B}'`, 'and as a username', /pass for/);
await works(B, name(B, ' Mod  Fan\u202E '), 'an ordinary name is fine');
is((await q(`select display_name d from public.profiles where id = '${B}'`))[0].d === 'Mod Fan', 'tidied');
await works(F, name(F, 'Village staff'), 'the Founder may use one');
let changes = 1; try { for (let i = 0; i < 20; i++) { await as(B, name(B, 'Bee ' + i)); changes++; } } catch { /* counted */ }
is(changes === 10, '10 name changes a week', changes);
await works(B, `update public.profiles set hide_planted = true, display_name = display_name, username = username where id = '${B}'`, 'saving the same name isn’t a change');
const join1 = async (k, meta) => { await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id(k), JSON.stringify(meta)]); return (await q(`select display_name n, avatar_url p from public.profiles where id = '${id(k)}'`))[0]; };
let j = await join1(7, { name: 'Lena', avatar_url: 'https://cdn.discordapp.com/avatars/1/a_b2.png' });
is(j.n === 'Lena' && j.p?.endsWith('a_b2.png'), 'a Discord sign-up keeps its name and picture', j);
j = await join1(8, { name: 'Moderator', avatar_url: 'https://evil.example/track.png' });
is(j.n === null && j.p === null, 'someone else’s picture address and a staff name are left out', j);
j = await join1(9, { name: 'y'.repeat(5000), avatar_url: 'https://cdn.discordapp.com.evil.example/x.png' });
is(j.n?.length === 40 && j.p === null, 'a long name is cut and a look-alike address left out', j);
const hook = async (p) => { await db.exec('set role supabase_auth_admin'); try { return (await q(`select public.only_discord_signups('{"user":{"app_metadata":{"provider":"${p}"}}}') r`))[0].r; } finally { await db.exec('reset role'); } };
is(Object.keys(await hook('discord')).length === 0 && (await hook('email')).error.http_code === 403, 'the sign-up hook lets Discord in and refuses email, run as Supabase’s sign-in service');
await refused(B, `select public.only_discord_signups('{}')`, 'players can’t call it');

console.log('Votes');
is((await as(null, `select * from public.draft_votes`)).length === 0, 'a visitor reads no votes');
is((await as(S, `select * from public.draft_votes`)).length === 0 && (await as(M, `select * from public.draft_votes where voter_id <> '${M}'`)).length === 0, 'nor does a game starter, or that game’s moderator');
is((await as(B, `select value from public.draft_votes where draft_id = '${before}'`))[0]?.value === -1, 'your own is there');
is(JSON.stringify(await as(null, `select * from public.draft_scores where draft_id = '${before}'`)) === scores, 'the total is as before', scores);
is(JSON.stringify(await as(null, `select public.profile_counts('${B}') c`)).replace(/"drafts":\d+|"started":\d+|"games":\{[^]*?\}\}?/g, '') === counts.replace(/"drafts":\d+|"started":\d+|"games":\{[^]*?\}\}?/g, '') || (await as(null, `select public.profile_counts('${B}') c`))[0].c.votes === 1, 'the profile’s vote count still counts it');
await works(B, `insert into public.draft_votes (draft_id, voter_id, value) values ('${before}', '${B}', 1) on conflict (draft_id, voter_id) do update set value = excluded.value`, 'changing your vote works as the app does it');
await works(B, `delete from public.draft_votes where draft_id = '${before}' and voter_id = '${B}'`, 'and taking it back');
await as(B, `insert into public.game_votes (game_id) values ('zed')`);
is((await as(null, `select public.game_vote_count('zed') c`))[0].c === 1 && (await as(S, `select * from public.game_votes`)).length === 0, 'a new game’s total shows, not who voted, even to its starter');
