// Checks 20270203000000_entry_chats.sql (Build 93): which entries' chats entry_chats gives, what it says of each, that everyone gets the same answer,
// that it writes nothing, and that it finds them by its index among many messages.
// Usage: node supabase/tests/entry-chats-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
process.on('uncaughtException', (e) => { console.log('  FAIL ' + String(e?.message ?? e).slice(0, 600), e?.where ?? ''); process.exit(1); });
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_entry_chats'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8');
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 1200))); process.exitCode = 1; } };
const same = (a, b, m) => is(isDeepStrictEqual(a, b), m, { now: a, want: b });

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
  set timezone = 'UTC';
`);
const run = async (f) => { try { await db.exec(read(f)); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);
await run(mine); await run(mine);
for (const f of files.filter((f) => f > mine)) await run(f);
const q = async (text) => (await db.query(text)).rows;
const readout = (await q(read(mine).split('-- Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).length === 4 && Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);

// The people, the games and their entries ------------------------------------------------------------------------------------
const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`, SEED = '5eed0000-0000-4000-8000-000000000001';
const [ADMIN, MOD, STRANGER, ANA, THEO, NOBODY] = Array.from({ length: 6 }, (_, i) => id(i + 1));
const card = (n) => `${String(n).padStart(8, '0')}-2222-4222-8222-222222222222`, draft = (n) => `${String(n).padStart(8, '0')}-3333-4333-8333-333333333333`;
const s = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);
const put = (table, rows) => db.exec(rows.map((r) => `insert into public.${table} (${Object.keys(r).join()}) overriding system value values (${Object.values(r).map(s).join()});`).join('\n'));
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
// No triggers from here: every row is put there as it is, whoever might have been allowed to write it.
await db.exec('set session_replication_role = replica; delete from public.games; delete from public.pinned_posts; delete from public.chat_messages;');
const people = [ADMIN, MOD, STRANGER, ANA, THEO, NOBODY, SEED];
await db.exec(people.map((u) => `insert into auth.users (id) values ('${u}');`).join('') + 'delete from public.profiles;');
await put('profiles', people.filter((u) => u !== NOBODY).map((u, i) => ({ id: u, username: `person_${i}`, display_name: u === THEO ? '' : `Person ${i}`, is_founder: u === ADMIN })));
await put('games', [['fw', 'live'], ['oot', 'live'], ['gone', 'archived']].map(([g, status]) => ({ id: g, title: g.toUpperCase(), status, preset: 'tactics-rpg' })));
await put('moderators', [{ profile_id: MOD, game_id: 'fw' }, { profile_id: MOD, game_id: 'gone' }]);
for (const g of ['fw', 'oot', 'gone']) {
  await put('app_pages', [{ game_id: g, page_key: 'people', title: 'Units', short: 'Units', position: 0 }]);
  await put('game_blocks', [{ game_id: g, block_key: 'units', page_key: 'people', type: 'characters', title: 'Units', position: 0 }, { game_id: g, block_key: 'loose', page_key: null, type: 'characters', title: 'On no Page', position: 1 }]);
}
/** An entry that's in the app. */
const entry = async (n, content = {}, game_id = 'fw', block_key = 'units') => {
  await put('cards', [{ id: card(n), game_id, block_key, slug: `thing-${n}` }]);
  if (content) await db.exec(`with r as (insert into public.card_revisions (card_id, content, summary) values ('${card(n)}', ${s({ name: `Thing ${n}`, ...content })}, 'x') returning id) insert into public.card_pointers (card_id, channel, revision_id) select '${card(n)}', 'stable', id from r`);
};
const PIC = [{ path: 'fw/a.webp', w: 10, h: 10 }], POLL = { options: [{ label: 'Archer' }, { label: 'Dancer' }], ends_at: ago(-40) };
let next = 1000;
const say = async (n, hours, more = {}) => { const m = { id: next++, scope: 'game', game_id: 'fw', thread_key: `card:${card(n)}`, body: 'Words', author_id: ANA, kind: 'chat', spoiler: false, created_at: ago(hours), ...more }; await put('chat_messages', [m]); return m.id; };
async function as(who, text) {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const chats = async (who = null, args = '') => (await as(who, `select public.entry_chats(${args}) as r`))[0].r;
const of = async (n, who) => (await chats(who)).find((c) => c.card === card(n));

// What it says --------------------------------------------------------------------------------------------------------------
await entry(1, { name: 'Alexandra' });
await say(1, 30, { attachments: PIC });
await say(1, 29);
const poll = await say(1, 20, { poll: POLL, body: 'Which class suits her best?' });
await say(1, 10, { author_id: THEO, body: 'Archer.' });
await say(1, 5, { kind: 'system', body: 'Updated' });
await say(1, 4, { removed_at: ago(1), body: 'Rude' });
await say(1, 3, { author_id: SEED, body: 'Made up' });
const all = await chats(), a = all[0];
is(all.length === 1 && a.id === poll && a.name === 'Alexandra' && a.page === 'Units' && a.game_id === 'fw' && a.body === 'Which class suits her best?' && a.author.id === ANA, 'a chat is its entry’s name and Page, and the newest poll or picture in it', all);
is(a.replies === 1 && a.last_by === 'person_4' && Math.abs(Date.parse(a.last_at) - Date.parse(ago(10))) < 60000, 'what was said since is counted, without removed messages, notes and made-up villagers', a);
same(a.keys, [`card:${card(1)}`], 'its one name is the entry’s');

// What's left out -----------------------------------------------------------------------------------------------------------
const out = [[2, {}, { }, 'only words'], [3, { spoiler: true }, { poll: POLL }, 'an entry that’s a spoiler'], [4, { spoiler: 'true' }, { poll: POLL }, 'a spoiler written as a word'], [5, null, { attachments: PIC }, 'an entry never published'],
  [7, {}, { attachments: PIC, spoiler: true }, 'a picture marked as a spoiler'], [8, {}, { poll: POLL, removed_at: ago(1) }, 'a removed poll'], [9, {}, { attachments: PIC, author_id: SEED }, 'a made-up villager’s picture'],
  [10, {}, { attachments: PIC, created_at: ago(24 * 15) }, 'talk from longer ago than two weeks'], [11, {}, { attachments: PIC, thread_key: `card:${card(11)}~abc123` }, 'a walkthrough’s step'], [12, { header: true }, { poll: POLL }, 'a band’s header'],
  [13, {}, { attachments: PIC, game_id: 'oot' }, 'a chat kept under another game']];
for (const [n, content, more] of out) { await entry(n, content); await say(n, 2, more); }
await entry(6, {}, 'fw', 'loose'); await say(6, 2, { attachments: PIC });
await entry(14, {}, 'gone'); await say(14, 2, { attachments: PIC, game_id: 'gone' });
await say(15, 2, { attachments: PIC, thread_key: null }); await say(15, 2, { attachments: PIC, thread_key: 'block:units' }); await say(15, 2, { attachments: PIC, thread_key: 'card:nonsense' });
for (const [who, name] of [[null, 'a visitor'], [STRANGER, 'a stranger']]) {
  const got = await chats(who);
  for (const [n, , , what] of out) is(!got.some((c) => c.card === card(n)), `${name} isn't given ${what}`);
  same(got.map((c) => c.card), [card(1)], `${name} isn't given an entry on no Page, a game taken down, the main chat or a Block's`);
}
const seen = await chats();
for (const [who, name] of [[STRANGER, 'a stranger'], [ANA, 'who asked the poll'], [MOD, 'a moderator']]) same((await chats(who)).filter((c) => c.game_id !== 'gone'), seen, `${name} gets what a visitor gets`);
is(!JSON.stringify(await chats(MOD)).includes('Rude') && (await of(8, MOD)) === undefined, 'a moderator isn’t given a removed message either');

// An older picture still counts while it's talked about, and a new one takes its place.
await say(10, 1, { body: 'Still here' });
is((await of(10))?.replies === 1, 'a picture from before those two weeks is there while people talk about it', await of(10));
const newer = await say(1, 0.5, { attachments: PIC });
is((await of(1)).id === newer && (await of(1)).replies === 0 && (await of(1)).last_by === null, 'a newer picture is the one shown, with nobody’s answer yet', await of(1));

// What was said about its updates is the same chat: under the update's name, and from before chats had names.
await put('drafts', [[1, 'stable'], [2, 'removed'], [3, 'stable']].map(([n, status]) => ({ id: draft(n), game_id: 'fw', block_key: 'units', kind: 'fact', title: 'Up', content: {}, author_id: ANA, status, action: 'edit', card_id: card(20) })));
await entry(20);
const first = await say(20, 9, { attachments: PIC, thread_key: null, linked_draft_id: draft(3) });
is((await of(20))?.id === first && (await of(20)).keys.length === 0, 'a picture from before chats had names is found by its update', await of(20));
const early = await say(20, 8, { poll: POLL, thread_key: `draft:${draft(1)}` });
await say(20, 7, { author_id: THEO }); await say(20, 6, { thread_key: null, linked_draft_id: draft(3) });
await say(20, 5, { attachments: PIC, thread_key: `draft:${draft(2)}` });
for (const who of [null, MOD]) {
  const c = await of(20, who);
  is(c?.id === early && c.replies === 2 && isDeepStrictEqual([...c.keys].sort(), [`card:${card(20)}`, `draft:${draft(1)}`]), `${who ? 'a moderator' : 'a visitor'}: a poll asked about its update is its chat’s, a removed update’s isn’t`, c);
}
await entry(21); await say(21, 1, { attachments: PIC, author_id: NOBODY });
is((await of(21))?.author.id === NOBODY && (await of(21)).author.username === null, 'someone without a profile doesn’t lose the chat', await of(21));

// How many, and in what order.
await put('cards', Array.from({ length: 40 }, (_, i) => ({ id: card(100 + i), game_id: 'oot', block_key: 'units', slug: `o-${i}` })));
for (let i = 0; i < 40; i++) { await db.exec(`with r as (insert into public.card_revisions (card_id, content, summary) values ('${card(100 + i)}', '{"name":"O"}', 'x') returning id) insert into public.card_pointers (card_id, channel, revision_id) select '${card(100 + i)}', 'stable', id from r`); await say(100 + i, 0.4 - i / 1000, { game_id: 'oot', attachments: PIC }); }
const many = await chats(), oot = many.filter((c) => c.game_id === 'oot');
same(oot.map((c) => c.card), Array.from({ length: 12 }, (_, i) => card(139 - i)), 'the newest twelve of a busy game, newest first');
is(many.some((c) => c.game_id === 'fw'), 'and a quieter game keeps its own');
same([(await chats(null, '14, 999')).filter((c) => c.game_id === 'oot').length, (await chats(null, 'null, null')).length, (await chats(null, '14, -5')).length], [24, many.length, 2], 'asking for more, for nothing or for less than nothing stays within its bounds');

// It only reads, and it's quick among many messages.
const count = async () => (await q('select (select count(*) from public.chat_messages) m, (select count(*) from public.write_log) w'))[0], had = await count();
await chats(STRANGER);
same(await count(), had, 'asking writes nothing');
await db.exec(`insert into public.chat_messages (id, scope, game_id, thread_key, body, author_id, kind, created_at) overriding system value select 100000 + g, 'game', 'fw', case when g % 3 = 0 then 'card:${card(2)}' else 'post:1' end, 'Words ' || g, '${ANA}', 'chat', now() from generate_series(1, 30000) g; analyze;`);
const sql = read(mine).split('language sql stable set search_path = public as $$')[1].split('$$;')[0].replaceAll('p_days', '14').replaceAll('p_each', '12');
const plan = JSON.stringify((await as(null, `explain (analyze, format json) ${sql}`))[0]), ms = Number(/"Execution Time":([\d.]+)/.exec(plan)?.[1]);
is(plan.includes('chat_holds_idx') && !/"Seq Scan"[^{}]*"Relation Name":"chat_messages"/.test(plan), `among 30,000 messages it goes by its index (${Math.round(ms)} ms here)`, plan.slice(0, 600));
await db.close();
