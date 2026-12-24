// Checks 20261226000000_seed_content.sql (Build 34): seed goes in once and comes out whole, real rows are word for word as
// they were, only staff see it, and nobody without the secret key can call it. Same stubs as forum-lines-check.mjs.
// Usage: node supabase/tests/seed-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_seed_content'));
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
for (const f of files.filter((f) => f < mine)) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const [MATT, S] = [6, 7].map(id), seed = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = async (text) => (await db.query(text)).rows;
await db.exec(`
  insert into auth.users (id) values ('${MATT}'), ('${S}');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MATT}', null);
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'units', 'people', 'characters', 'Units', 0);
  insert into public.cards (game_id, block_key, slug) values ('fw', 'units', 'roca');
  insert into public.card_revisions (card_id, content, summary) select id, '{"name":"Roca"}', 'first' from public.cards;
  insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions;
  insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, card_id) select 'fw', 'units', 'fact', 'Roca', '{"name":"Roca"}', '${MATT}', 'stable', id from public.cards;
  insert into public.chat_messages (scope, author_id, body, topic_id) select 'site', '${MATT}', 'My own post', id from public.chat_topics where scope = 'site' and key = 'general';
  insert into public.chat_messages (game_id, author_id, body) values ('fw', '${S}', 'A real hello');
`);
const sql = readFileSync(join(process.argv[2], mine), 'utf8');
try { await db.exec(sql); await db.exec(sql); } catch (e) { console.log(`MIGRATION ERROR in ${mine}: ${e.message}`); process.exit(1); }
for (const f of files.filter((f) => f > mine)) await db.exec(readFileSync(join(process.argv[2], f), 'utf8'));
const readout = (await q(sql.split('-- 6. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

/** As a visitor (null), a villager, or the secret key ('service'), the way the browser or the script asks. */
async function as(who, text) {
  await db.exec(`set role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who && who !== 'service' ? who : ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
async function refused(who, text, m) { try { await as(who, text); is(false, m); } catch (e) { is(/permission denied|row-level security|policy/.test(e.message), m, e.message); } }

const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
const real = Number((await q(`select id from public.chat_messages where author_id = '${MATT}'`))[0].id);
const win = (await q(`select id from public.drafts`))[0].id, card = 'card:' + (await q(`select id from public.cards`))[0].id;
const say = (key, author, h, more = {}) => ({ key, author: seed(author), scope: 'game', game: 'fw', body: `Message ${key}`, at: ago(h), ...more });
const like = (key, n, emoji = '👍') => ({ key, profile: seed(n), emoji, at: ago(20) });
const data = {
  accounts: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: seed(n), username: `seed_${n}`, name: `Seed ${n}`, at: ago(900) })),
  messages: [
    say('p', 1, 90, { topic: 'help' }), say('a', 2, 80, { thread: '@p', reply: 'p' }), say('b', 1, 70, { thread: '@p', body: `Ask <@${MATT}>` }),
    say('c', 3, 60, { thread: '@p' }), say('d', 3, 50, { thread: card }), say('e', 4, 40, { thread: card, spoiler: true }),
    say('f', 2, 30, { scope: 'site', game: null, thread: `post:${real}`, reply_id: real }),
  ],
  // "a" may make a line; "c" and "d" are just as popular, and may not.
  reactions: [...['a', 'c', 'd'].flatMap((key) => [1, 4, 5, 6, 7].map((n) => like(key, n))), ...['a', 'c', 'd'].map((key) => like(key, 7, '🔥'))],
  busy: ['a'], wins: [win],
  follows: [{ who: MATT, scope: 'game', game: 'fw', thread: '@p', unread: 2 }, { who: MATT, scope: 'game', game: 'fw', thread: card, unread: 0 }],
};
const add = async () => (await as('service', `select public.seed_add('${JSON.stringify(data).replace(/'/g, "''")}') as r`))[0].r;
const remove = async () => (await as('service', `select public.seed_remove() as r`))[0].r;
const snapshot = async () => {
  const out = {};
  for (const t of ['auth.users', ...'profiles chat_messages chat_reactions chat_mentions chat_thread_marks forum_lines drafts draft_votes draft_credits badge_awards badges inbox write_log cards card_revisions card_pointers games'.split(' ').map((t) => 'public.' + t)]) {
    out[t] = JSON.stringify(await q(`select to_jsonb(t) as r from ${t} t order by to_jsonb(t)::text`));
  }
  return out;
};

const before = await snapshot();
const first = await add();
is(first.added && first.after.accounts.seed === 7 && first.after.messages.seed === 9, 'seed is added: 7 accounts, 7 messages and 2 system lines', first);
is((await add()).added === false && (await as('service', `select public.seed_counts() as r`))[0].r.messages.seed === 9, 'adding again adds nothing');
is(first.after.drafts.seed + first.after.votes.seed + first.after.badges.seed === 0 && first.after.drafts.real === 1, 'no drafts, votes or badges');
const posted = await q(`select kind from public.forum_lines where posted_at is not null order by kind`);
is(posted.map((l) => l.kind).join() === 'busy,win', 'one busy comment and one win are posted', posted);
is((await q(`select count(*)::int as n from public.forum_lines where posted_at is null and dropped_at is null`))[0].n === 0, 'no line waits to take a real one\'s place');
const chats = await as(MATT, `select thread_key, unread from public.my_chats()`);
is(chats.some((x) => x.thread_key.startsWith('post:') && x.unread === 2) && chats.some((x) => x.thread_key === card && x.unread === 0), 'the follows have the unread counts asked for', chats);
const why = (await as(MATT, `select why from public.chat_mentions where read_at is null order by why`)).map((r) => r.why).join();
is(why === 'reply,tag', 'one tag and one direct reply wait', why);

// Who sees it, and who can touch it ---------------------------------------------------------------------------------------
const seen = async (who) => (await as(who, `select count(*)::int as n from public.chat_messages where author_id::text like '5eed0000-%' or event ->> 'seed' = 'true'`))[0].n;
is(await seen(null) === 0 && await seen(S) === 0 && await seen(MATT) === 9, 'only staff see it');
is((await as(null, `select id from public.profiles`)).length === 2 && (await as(MATT, `select id from public.profiles`)).length === 9, 'nor its accounts');
is((await as(null, `select id from public.chat_messages`)).length === 2, 'real messages read as before');
await as('service', `select public.seed_show(true)`);
is(await seen(null) === 9, 'shown to everyone when asked');
await as('service', `select public.seed_show(false)`);
is(await seen(null) === 0, 'and hidden again');
for (const [who, name] of [[null, 'a visitor'], [S, 'a stranger'], [MATT, 'a moderator']]) {
  for (const call of ['seed_remove()', `seed_add('{}')`, 'seed_counts()', 'seed_show(true)']) await refused(who, `select public.${call}`, `${name} can't call ${call}`);
  await refused(who, `select * from public.seed_rows`, `${name} can't read the list`);
  await refused(who, `insert into public.seed_rows values ('show', 'everyone')`, `${name} can't write it`);
}
await db.exec(readFileSync(join(process.argv[2], files.find((f) => f.includes('_limits'))), 'utf8'));
is(await seen(null) === 0 && (await as(null, `select id from public.chat_messages`)).length === 2, 'rerunning the limits SQL leaves visitors reading, and seed hidden');
const locked = await q(`select 1 from auth.users where public.is_seed(id) and (encrypted_password <> '' or banned_until < now() + interval '100 years' or email not like '%.invalid')`);
is(locked.length === 0, 'seed accounts have no password, no real address, and are banned');

// Removing ----------------------------------------------------------------------------------------------------------------
const gone = await remove();
is(Object.values(gone.after).every((v) => v.seed === 0), 'all of it is gone', gone.after);
const after = await snapshot(), moved = Object.keys(before).filter((t) => before[t] !== after[t]);
is(!moved.length, 'every real row is word for word as it was', moved);

await add();
const p = (await q(`select id from public.chat_messages where body = 'Message p'`))[0].id;
await as(MATT, `insert into public.chat_messages (game_id, author_id, body, thread_key) values ('fw', '${MATT}', 'My reply', 'post:${p}')`);
await as(MATT, `select public.mark_chat_read('site', null, 'post:${real}', 999999)`);
const again = await remove();
is(again.real_replies_taken_back === 1 && (await q(`select 1 from public.chat_messages where body = 'My reply' and removed_at is not null`)).length === 1, 'a real reply in a made-up post is taken back, not deleted', again);
const stands = Number((await q(`select last_read_id from public.chat_thread_marks where profile_id = '${MATT}' and thread_key = 'post:${real}'`))[0].last_read_id);
is(stands >= real && stands < Number(p), 'a read mark on a made-up message steps back to a real one', stands);

const HG = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
await refused(S, `select public.seed_remove()`, 'a new game\'s starter can\'t call it either');
await add();
await refused(S, `insert into public.chat_messages (game_id, author_id, body) values ('${HG}', '${seed(1)}', 'Hi')`, 'nor post as a seed account');
