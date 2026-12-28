// Checks 20270104000000_limit_settings.sql (docs/staff.md, "Settings"): the normal amounts, changing them for the village and for one
// game, by role, who may, and the direct table write as a visitor, a stranger and a new game's starter.
// Usage: node supabase/tests/limit-settings-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.endsWith('_limit_settings.sql'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
  grant usage on schema auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// A and B play; K joined today; S started a game; M is a game mod of fw; V an ArchMod; F the Founder (Admin).
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const A = id(1), B = id(2), K = id(3), S = id(4), M = id(5), V = id(6), F = id(7), all = [A, B, K, S, M, V, F];
await db.exec(`
  insert into auth.users (id) values ${all.map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '1 year' where id <> '${K}';
  insert into public.games (id, title, short_title, status, preset) values ('fw', 'Fortune''s Weave', 'Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'Ocarina', 'live', 'tactics-rpg'), ('zed', 'Zed Quest', 'Zed', 'draft', 'custom');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${V}', null, null), ('${M}', 'fw', now()), ('${S}', 'zed', null);
  update public.profiles set is_founder = true where id = '${F}';
  insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('fw', 'units', 'Units', 'Units', 'Users', 1), ('oot', 'units', 'Units', 'Units', 'Users', 1), ('zed', 'units', 'Units', 'Units', 'Users', 1);
  insert into public.game_blocks (game_id, block_key, page_key, title, type, icon) values ('fw', 'units', 'units', 'Units', 'characters', 'Users'), ('oot', 'units', 'units', 'Units', 'characters', 'Users'), ('zed', 'units', 'units', 'Units', 'characters', 'Users');
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
const why = async (who, text) => { try { await as(who, text); return null; } catch (e) { return e; } };
const refused = async (who, text, m, re = /permission denied|row-level security/) => { const e = await why(who, text); is(e && re.test(e.message), m, e?.message ?? 'it went through'); return e; };
const works = async (who, text, m) => { const e = await why(who, text); is(!e, m, e?.message); };

await run(mine);
const readout = (await run(mine)).rows[0];
is(Object.values(readout).every((v) => v === true), 'it runs twice and its readout is all true', readout);

/** How many of these someone gets through before the first refusal (at most `most`), and what they're told. */
const until = async (who, sql, most) => { for (let i = 0; i < most; i++) { const e = await why(who, sql(i)); if (e) return [i, e.message, e.hint]; } return [most, null]; };
const card = {};
for (const g of ['fw', 'oot', 'zed']) card[g] = (await q(`insert into public.cards (game_id, block_key, slug) values ('${g}', 'units', 'ash') returning id`))[0].id;
for (const g of Object.keys(card)) await db.exec(`with r as (insert into public.card_revisions (card_id, content) values ('${card[g]}', '{"name":"Ash"}') returning id) insert into public.card_pointers (card_id, channel, revision_id) select '${card[g]}', 'stable', id from r`);
let n = 0;
const video = (who, g = 'fw') => () => `insert into public.videos (card_id, youtube_id, start_seconds, added_by) values ('${card[g]}', '${String(++n).padStart(11, 'a')}', 0, '${who}')`;
const say = (who, g = 'fw') => () => `insert into public.chat_messages (game_id, author_id, body) values ('${g}', '${who}', 'Words ${++n}')`;
const draft = (who, g = 'fw') => () => `insert into public.drafts (game_id, block_key, kind, title, content, source, author_id, status) values ('${g}', 'units', 'fact', 'Unit ${++n}', '{"name":"Unit ${n}"}', 'I saw it', '${who}', 'open')`;
const vote = (who, d) => `insert into public.draft_votes (draft_id, voter_id, value) values ('${d}', '${who}', 1)`;
const picture = (who, g = 'fw') => () => `insert into storage.objects (bucket_id, name, owner, owner_id) values ('chat-images', '${g}/${who}/${++n}.webp', '${who}', '${who}')`;
const clear = () => db.exec(`delete from public.videos; delete from public.write_log; update public.chat_messages set created_at = created_at - interval '2 days'; update public.drafts set created_at = created_at - interval '2 days'; delete from storage.objects;`);
const set = (kind, g, amounts) => `select public.set_limit('${kind}', ${g ? `'${g}'` : 'null'}, '${JSON.stringify(amounts)}')`;
const setBy = async (who, kind, g, amounts) => { const e = await why(who, set(kind, g, amounts)); if (e) is(false, `setting ${kind}`, e.message); };

console.log('Normal amounts, as before');
let r = await until(A, video(A), 12);
is(r[0] === 10 && r[1] === 'Slow down a little: 10 videos an hour at most.' && /^again:/.test(r[2]), 'a villager adds 10 videos an hour', r);
r = await until(K, video(K), 5);
is(r[0] === 3 && r[1] === 'New accounts can add 3 videos a day.' && /^again:\d{4}-\d\d-\d\dT[\d:]+Z$/.test(r[2]), 'a new account 3 a day, and hears when again', r);
for (const [who, m] of [[V, 'an ArchMod'], [F, 'the Admin']]) is((await until(who, video(who), 15))[0] === 15, `${m} has no limit on videos`);
r = await until(A, say(A), 12);
is(r[0] === 10 && r[1] === 'Slow down a little: 10 messages a minute at most.', 'a villager sends 10 messages a minute', r);
r = await until(K, say(K), 12);
is(r[0] === 5 && r[1] === 'New accounts can send 5 messages a minute.', 'a new account 5', r);
await db.exec(`insert into public.moderators (profile_id, game_id) values ('${K}', 'zed')`);
await clear();
is((await until(K, say(K, 'zed'), 12))[0] === 5, "starting a game doesn't lift a new account's 5 messages");
is((await until(K, draft(K, 'zed'), 65))[0] === 65, '...but does lift the 60 suggestions, in that game');
r = await until(K, draft(K, 'fw'), 65);
is(r[0] === 0 && r[1] === 'New accounts can send 60 suggestions a day.', '...and those count elsewhere', r);
await db.exec(`delete from public.moderators where profile_id = '${K}'`);
await clear();
r = await until(A, picture(A), 52);
is(r[0] === 50 && r[1] === 'Slow down a little: 50 pictures a day at most.', 'a villager adds 50 pictures a day', r);
await db.exec('delete from storage.objects');
is((await until(A, picture(A), 1))[0] === 0, '...and taking them away makes no room');
is((await until(F, picture(F), 55))[0] === 55, 'the Admin has no limit on pictures');
await clear();

console.log('Who may change them');
for (const [who, m] of [[A, 'a villager'], [S, 'a starter'], [M, 'a game mod']]) {
  await refused(who, set('video', null, { villager: 50 }), `${m} can't`, /for ArchMods and the Admin/);
  await refused(who, set('video', 'zed', { villager: 50 }), `${m} can't for a game`, /for ArchMods and the Admin/);
  await refused(who, `select public.staff_limits()`, `${m} can't read the screen`, /for ArchMods and the Admin/);
}
await refused(null, set('video', null, { villager: 50 }), 'nor a visitor');
await refused(null, `select public.staff_limits()`, 'nor read it');
for (const who of [null, A, S, V]) for (const t of ['limit_kinds', 'limit_settings', 'write_log']) {
  const cells = { limit_kinds: `(kind) values ('zz')`, limit_settings: `(kind, role, amount) values ('video', 'villager', 900)`, write_log: `(who, kind) values ('${A}', 'picture')` }[t];
  const e = [await why(who, `insert into public.${t} ${cells}`), await why(who, `update public.${t} set kind = kind`), await why(who, `delete from public.${t}`), await why(who, `select * from public.${t}`)];
  is(e.every((x) => /permission denied/.test(x?.message)), `${who ? { [A]: 'a stranger', [S]: 'a starter', [V]: 'an ArchMod' }[who] : 'a visitor'} can't touch ${t} by hand`, e.map((x) => x?.message ?? 'went through'));
}
for (const f of [`limit_hold('video', '${A}', null)`, `limit_of('video', '${A}', null)`, `limit_role('video', '${A}', null)`, `limit_votes('video_votes', '${A}')`, `limit_stop('video', 'new', 1)`]) await refused(A, `select public.${f}`, `nobody calls ${f.split('(')[0]}`);
await refused(V, set('video', null, { admin: 1 }), "an ArchMod can't change the Admin's own", /Only the Admin/);
for (const [amounts, m] of [[{ villager: null }, 'a villager without a limit'], [{ new: null }, 'a new account'], [{ starter: null }, 'or a starter']]) await refused(F, set('video', null, amounts), `${m} is refused, even from the Admin`, /always keep a number/);
for (const bad of [1001, -1, 1.5, '20', true, 1e9]) await refused(F, set('video', null, { villager: bad }), `${JSON.stringify(bad)} isn't an amount`, /whole number/);
await refused(F, set('video', null, { king: 1 }), 'a role that is not there', /role isn't here/);
await refused(F, set('nope', null, { villager: 1 }), 'a limit that is not there', /isn't here/);
await refused(F, set('video', 'nope', { villager: 1 }), 'a game that is not there', /isn't here/);
await refused(F, set('vote', 'fw', { villager: 1 }), "votes can't differ by game", /same in every game/);
await refused(F, set('video', null, {}), 'nothing to change', /Nothing/);
is((await q('select count(*)::int c from public.limit_settings'))[0].c === 0, 'none of that left anything behind');

console.log('For the whole village');
await works(F, set('video', null, { admin: 4, villager: 2, mod: null }), 'the Admin sets three roles at once');
r = await until(F, video(F), 6);
is(r[0] === 4, 'the Admin can have a limit again', r);
is((await until(A, video(A), 4))[0] === 2, 'a villager 2');
is((await until(M, video(M), 12))[0] === 12, 'a game mod none, in their game');
is((await until(M, video(M, 'oot'), 1))[0] === 0, '...and a villager everywhere else');
is((await q(`select subject s, action a, actor from public.mod_log order by id desc limit 1`))[0].s === 'Videos an hour: Villagers 2, Game mods no limit, Admin 4', 'it is in the log, in words', (await q(`select subject from public.mod_log order by id desc limit 1`)));
await setBy(V, 'video', null, { villager: 0 });
r = await until(B, video(B), 2);
is(r[0] === 0 && r[1] === 'Adding videos is switched off right now.', '0 switches it off', r);
await run(mine);
is((await until(B, video(B), 2))[0] === 0, 'running the migration again keeps what was set');
await setBy(V, 'video', null, { villager: 'normal' });
is((await until(B, video(B), 12))[0] === 10, '"normal" puts it back');
await clear();
await setBy(F, 'video', null, { admin: 'normal', mod: 'normal' });

console.log('For one game');
await setBy(V, 'video', 'fw', { villager: 12 });
is((await until(A, video(A, 'fw'), 14))[0] === 12, "a game's own amount wins there");
is((await until(A, video(A, 'oot'), 12))[0] === 10, "...what's done there doesn't count elsewhere");
is((await until(A, video(A, 'fw'), 1))[0] === 0, '...nor the other way round');
is((await until(M, video(M, 'fw'), 12))[0] === 10, 'a role the game says nothing about keeps the village amount');
await setBy(V, 'message', 'fw', { villager: 2 });
is((await until(B, say(B, 'fw'), 5))[0] === 2, 'messages in one game');
is((await until(B, say(B, 'oot'), 12))[0] === 10, '...the others as before');
const topic = (await q(`select id from public.chat_topics where scope = 'talk' limit 1`))[0].id;
is((await why(B, `insert into public.chat_messages (scope, author_id, body, topic_id) values ('talk', '${B}', 'Hi', ${typeof topic === 'number' ? topic : `'${topic}'`})`))?.message === 'Slow down a little: 10 messages a minute at most.', '...and Village talk counts with the others');
await setBy(V, 'picture', 'fw', { villager: 1 });
is((await until(B, picture(B, 'fw'), 3))[0] === 1 && (await until(B, picture(B, 'oot'), 3))[0] === 3, 'pictures by game too');
const screen = (await as(V, `select public.staff_limits('fw') s`))[0].s, v = screen.find((x) => x.kind === 'video');
is(v.game.villager === 12 && v.normal.villager === 10 && v.normal.admin === null && v.games.join() === 'fw' && !screen.some((x) => x.kind === 'vote'), 'the screen for a game', v);
const whole = (await as(F, `select public.staff_limits() s`))[0].s;
is(whole.length === 13 && whole.every((x) => Object.keys(x.game).length === 0) && whole[0].kind === 'message', 'and for the village', whole.length);

console.log('The rest');
await clear();
const d = (await as(A, draft(A)() + ' returning id'))[0].id, d2 = (await as(A, draft(A)() + ' returning id'))[0].id;
await setBy(V, 'vote', null, { villager: 1 });
await works(B, vote(B, d), 'one vote');
await refused(B, vote(B, d2), 'and not a second', /1 vote an hour at most/);
await setBy(V, 'vote', null, { villager: 'normal' });
const batch = () => `select public.send_batch('fw', 'units', 'My sheet ${++n}', 'My own notes', '[{"content":{"name":"Row ${n}"}}]'::jsonb)`;
r = await until(A, () => batch(), 5);
is(r[0] === 3 && r[1] === 'Slow down a little: 3 sheets a day at most.', '3 sheets a day', r);
is((await until(V, () => batch(), 5))[0] === 5, 'none for an ArchMod');
const start = () => `select public.start_game('Game ${++n} of many', 'Many ${n}', 'PC', '2027-02-01'::date, 'RPG', 'fantasy')`;
r = await until(A, start, 3);
is(r[0] === 1 && r[1] === 'Slow down a little: 1 game a day at most.', '1 new game a day', r);
is((await until(F, start, 3))[0] === 3, 'none for the Admin, who has no moderator row');
await db.exec(`insert into public.chat_messages (game_id, author_id, body, created_at) select 'fw', '${V}', 'Spam ' || i, now() from generate_series(1, 9) i`);
await db.exec(`update public.chat_messages set created_at = created_at - interval '2 days'`);
await db.exec(`insert into public.chat_messages (game_id, author_id, body) select 'oot', '${M}', 'Spam ' || i from generate_series(1, 9) i`);
await db.exec(`insert into public.chat_messages (game_id, author_id, body) select 'oot', '${S}', 'Spam ' || i from generate_series(1, 9) i`);
const flags = await until(B, () => `insert into public.flags (message_id, reason, reporter_id) select m.id, 'spam', '${B}' from public.chat_messages m where m.author_id <> '${B}' and m.kind = 'chat' and m.removed_at is null and not exists (select 1 from public.flags f where f.message_id = m.id and f.reporter_id = '${B}') limit 1`, 22);
is(flags[0] === 20, 'reports keep their fixed 20 an hour', flags);
