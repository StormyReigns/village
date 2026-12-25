// Checks 20261231300000_safety_gaps.sql: a message lists only its author's own pictures, live signals are sent only by someone
// signed in and not muted, and new accounts (new here and on Discord) have lower limits. Direct table writes, as everyone.
// Usage: node supabase/tests/safety-gaps-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_safety_gaps'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create schema realtime;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create table realtime.messages (topic text, extension text, payload jsonb);
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, realtime to anon, authenticated;
  grant select, insert, update on realtime.messages to anon, authenticated;
  grant execute on function auth.uid(), realtime.topic() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// OLD joined long ago; PAL joined today with an old Discord account; NEW joined today with a Discord account made today; MAIL has
// none; S starts a game; V is Village-wide, all three new too.
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [OLD, PAL, NEW, MAIL, S, V] = [1, 2, 3, 4, 5, 6].map(id);
const snow = (daysAgo) => ((BigInt(Date.now() - Math.round(daysAgo * 864e5)) - 1420070400000n) << 22n).toString();
await db.exec(`
  insert into auth.users (id) values ${[OLD, PAL, NEW, MAIL, S, V].map((x) => `('${x}')`)};
  insert into auth.identities values ('${OLD}', 'discord', '${snow(0)}'), ('${PAL}', 'discord', '${snow(31)}'), ('${NEW}', 'discord', '${snow(29)}'), ('${S}', 'discord', '${snow(0)}'), ('${V}', 'discord', '${snow(0)}');
  update public.profiles set created_at = now() - interval '3 days' where id = '${OLD}';
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${V}', null);
  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('fw', 'units', 'Units', 'Units', 'Users', 'berry', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'units', 'Units', 'units', 'characters');
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text, topic = '') => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true), set_config('realtime.topic', '${topic}', true);`);
  return (await tx.query(text)).rows;
});
const refused = async (who, text, m, why = /permission denied|row-level security/, topic) => { try { await as(who, text, topic); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } };
const works = async (who, text, m, topic) => { try { const r = await as(who, text, topic); is(true, m); return r; } catch (e) { is(false, m, e.message); } };

const GAME = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
const FILE = 'aaaaaaaa-1111-4111-8111-111111111111.webp';
const post = (who, path, extra = '') => `insert into public.chat_messages (game_id, author_id, body, attachments${extra && ', scope'}) values (${extra ? 'null' : `'fw'`}, '${who}', 'Look', '[{"path":${JSON.stringify(path)},"w":1,"h":1}]'${extra && `, '${extra}'`}) returning id`;
is((await as(OLD, post(OLD, `fw/${PAL}/${FILE}`))).length === 1, 'before: a message could list someone else’s picture');

await run(mine);
const readout = (await run(mine)).rows[0];
is(Object.values(readout).every((v) => v === true), 'it runs twice, and its readout says true on every line', readout);

console.log('Pictures');
const OWN = /one you uploaded/;
const kept = await works(OLD, post(OLD, `fw/${OLD}/${FILE}`), 'your own picture, in this game’s folder');
await refused(OLD, post(OLD, `fw/${PAL}/${FILE}`), 'not someone else’s', OWN);
await refused(OLD, post(OLD, `${GAME}/${OLD}/${FILE}`), 'nor from another game', OWN);
await refused(OLD, post(OLD, `fw/${OLD}/../${PAL}/${FILE}`), 'nor by a way round', OWN);
await refused(OLD, post(OLD, `fw/${OLD}/${FILE}/x`), 'nor a longer address', OWN);
await refused(OLD, post(OLD, `fw/${OLD}/`), 'nor a whole folder', OWN);
await refused(OLD, `insert into public.chat_messages (game_id, author_id, body, attachments) values ('fw', '${OLD}', 'x', '[{"w":1}]')`, 'nor no address at all', OWN);
await refused(OLD, `insert into public.chat_messages (game_id, author_id, body, attachments) values ('fw', '${OLD}', 'x', '["fw/${PAL}/${FILE}"]')`, 'nor a bare word', OWN);
await refused(OLD, `insert into public.chat_messages (game_id, author_id, body, attachments) values ('fw', '${OLD}', 'x', '[{"path":"fw/${OLD}/${FILE}"},{"path":"fw/${PAL}/${FILE}"}]')`, 'nor as the second of two', OWN);
await refused(OLD, `update public.chat_messages set attachments = '[{"path":"fw/${PAL}/${FILE}"}]' where id = ${kept?.[0].id}`, 'nor swapped in afterwards');
await db.exec(`insert into public.chat_topics (scope, key, name) select 'talk', 'pics', 'Pics' where not exists (select 1 from public.chat_topics where scope = 'talk')`);
const talk = (path) => `insert into public.chat_messages (scope, author_id, body, topic_id, attachments) select 'talk', '${OLD}', 'Look', id, '[{"path":"${path}"}]' from public.chat_topics where scope = 'talk' limit 1 returning id`;
await works(OLD, talk(`_talk/${OLD}/${FILE}`), 'outside a game, from that place’s folder');
await refused(OLD, talk(`_site/${OLD}/${FILE}`), '...and no other', OWN);

console.log('Live signals');
const send = (ext = 'broadcast') => `insert into realtime.messages (topic, extension) values ('t', '${ext}')`;
await works(PAL, send(), 'someone signed in can send one', 'signals:workshop:fw');
await refused(null, send(), 'a visitor can’t', undefined, 'signals:workshop:fw');
await refused(PAL, send(), 'nobody sends on any other private line', undefined, 'elsewhere');
await refused(PAL, send('presence'), 'nor says who’s present on this one', undefined, 'signals:workshop:fw');
is((await as(null, 'select 1 from realtime.messages', 'signals:workshop:fw')).length === 1, 'a visitor can listen');
is((await as(PAL, 'select 1 from realtime.messages', 'elsewhere')).length === 0, 'nobody listens anywhere else');
await as(V, `select public.mute_villager('${PAL}', 'fw', 1, 'Spamming')`);
await works(PAL, send(), 'muted in one game: still can', 'signals:workshop:oot');
const mute = (await as(V, `select public.mute_villager('${PAL}', null, 1, 'Spamming') as id`))[0].id;
await refused(PAL, send(), 'muted everywhere: can’t', undefined, 'signals:workshop:fw');
await as(V, `select public.unmute_villager(${mute})`);
await db.exec(`update public.mutes set lifted_at = now() where lifted_at is null`);
await works(PAL, send(), 'lifted: can again', 'signals:workshop:fw');
await refused(null, 'select public.can_signal()', 'visitors can’t call the check');

console.log('New accounts');
const isNew = async (who) => (await q(`select public.is_new_account('${who}') as n`))[0].n;
for (const [who, want, m] of [[OLD, false, 'here 3 days: not new, whatever their Discord'], [PAL, false, 'here today, on Discord 31 days: not new'], [NEW, true, 'here today, on Discord 29 days: new'], [MAIL, true, 'here today, without Discord: new'], [V, false, 'Village-wide moderators never are']]) is(await isNew(who) === want, m);
await refused(NEW, `select public.is_new_account('${PAL}')`, 'nobody can ask about someone else');
const say = (who) => `insert into public.chat_messages (game_id, author_id, body) values ('fw', '${who}', 'Hello')`;
const most = async (who, text, tries) => { let n = 0; try { for (; n < tries; n++) await as(who, text); } catch (e) { return [n, e.message]; } return [n, '']; };
const chat = await most(NEW, say(NEW), 12);
is(chat[0] === 5 && /New accounts can send 5/.test(chat[1]), 'new: 5 messages a minute', chat);
await db.exec(`alter table public.chat_messages disable trigger user; insert into public.chat_messages (game_id, author_id, body, created_at) select 'fw', '${NEW}', 'Hi', now() - interval '10 minutes' from generate_series(1, 55);
  update public.chat_messages set created_at = now() - interval '5 minutes' where author_id = '${NEW}' and created_at > now() - interval '1 minute'; alter table public.chat_messages enable trigger user;`);
await refused(NEW, say(NEW), '...and 60 an hour', /60 messages an hour/);
const pal = await most(PAL, say(PAL), 12);
is(pal[0] === 10 && /10 messages a minute/.test(pal[1]), 'everyone else: 10 a minute, as before', pal);
const draft = (who, game, block) => `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('${game}', '${block}', 'fact', 'Vee', '{"name":"Vee"}', '${who}')`;
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('${GAME}', 'units', 'Units', 'Units', 'Users', 'berry', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('${GAME}', 'units', 'Units', 'units', 'characters');
  alter table public.drafts disable trigger user;
  insert into public.drafts (game_id, block_key, kind, title, content, author_id) select g, 'units', 'fact', 'Vee', '{"name":"Vee"}', w::uuid from (values ('fw', '${NEW}'), ('fw', '${PAL}'), ('${GAME}', '${S}')) v(g, w), generate_series(1, 59);
  update public.drafts set created_at = now() - interval '2 hours'; alter table public.drafts enable trigger user;`);
await works(NEW, draft(NEW, 'fw', 'units'), 'new: a 60th Draft in a day');
await refused(NEW, draft(NEW, 'fw', 'units'), '...not a 61st', /60 changes a day/);
for (const [who, g, m] of [[PAL, 'fw', 'everyone else goes on'], [S, GAME, 'so does a new starter, building their own game']]) { await as(who, draft(who, g, 'units')); await works(who, draft(who, g, 'units'), m); }
const vote = `insert into public.game_votes (game_id) values ('${GAME}')`;
await refused(NEW, vote, 'new: no vote to launch a game yet, and it says from when', /you can vote for a game from \d+ \w+, \d\d:\d\d UTC/);
await refused(MAIL, vote, '...nor without Discord', /account is new/);
is((await q(`select count(*)::int n from public.game_votes`))[0].n === 0, 'and nothing was counted');
await works(PAL, vote, 'an invited friend with an older Discord account votes at once');
await db.exec(`update public.profiles set created_at = now() - interval '49 hours' where id = '${NEW}'`);
await works(NEW, vote, 'after 2 days, so can they');
await works(NEW, say(NEW), '...and chat as everyone does');
