// Checks 20270130000000_forum_list.sql (Build 77, slice 2): forum_list and the wider my_chats say what the separate reads they replace
// said, for a visitor, a stranger, a muted villager, a game's moderator, a new game's starter, an ArchMod and the Admin. The old reads are written out here as the site
// asked them (usePosts.ts, usePins.ts and your-chats.ts before this), and each is asked as that person, so the tables' own rules decide
// both sides. The forums are made up by a fixed dice roll, with everything that must stay out of them: removed posts and replies, a game taken down, and made-up villagers.
// Usage: node supabase/tests/forum-list-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
process.on('uncaughtException', (e) => { console.log('  FAIL ' + String(e?.message ?? e).slice(0, 600), e?.where ?? ''); process.exit(1); });
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = files.find((f) => f.includes('_forum_list'));
const read = (f) => readFileSync(join(process.argv[2], f), 'utf8');
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 1200))); process.exitCode = 1; } };
/** The first thing two lists don't agree on. */
const differs = (a, b) => { const i = Array.from({ length: Math.max(a.length, b.length) }, (_, n) => n).find((n) => !isDeepStrictEqual(a[n], b[n])); return { at: i, now: a[i], before: b[i], sizes: [a.length, b.length] }; };
const same = (a, b, m) => is(isDeepStrictEqual(a, b), `${m} (${a.length})`, Array.isArray(a) ? differs(a, b) : { now: a, before: b });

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
const q = async (text) => (await db.query(text)).rows;
const before = (await q(`select pg_get_functiondef('public.my_chats(int)'::regprocedure) as d`))[0].d;
await run(mine); await run(mine);
for (const f of files.filter((f) => f > mine)) await run(f);
const readout = (await q(read(mine).split('-- Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).length === 4 && Object.values(readout).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', readout);
// The function as it was, under another name, to compare with.
await db.exec(before.replace('public.my_chats(', 'public.my_chats_before(') + '; grant execute on function public.my_chats_before(int) to authenticated;');

// The people, and the forums ------------------------------------------------------------------------------------------------
const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`, seed = (n) => `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ADMIN, ARCH, MOD, MUTED, STRANGER, STARTER, P1, P2, P3] = Array.from({ length: 9 }, (_, i) => id(i + 1));
const real = [ADMIN, ARCH, MOD, MUTED, STRANGER, STARTER, P1, P2, P3], seeds = [1, 2, 3].map(seed);
const card = (n) => `${String(n).padStart(8, '0')}-2222-4222-8222-222222222222`, draft = (n) => `${String(n).padStart(8, '0')}-3333-4333-8333-333333333333`;
let turn = 20270130;
/** The same rolls every run. */
const dice = () => { turn = (turn * 1103515245 + 12345) % 2147483648; return turn / 2147483648; };
const roll = (n) => Math.floor(dice() * n), pick = (l) => l[roll(l.length)];
const s = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);
const put = (table, rows) => db.exec(rows.map((r) => `insert into public.${table} (${Object.keys(r).join()}) overriding system value values (${Object.values(r).map(s).join()});`).join('\n'));
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();

// No triggers from here: every row is put there as it is, whoever might have been allowed to write it.
await db.exec(`set session_replication_role = replica; delete from public.games; delete from public.pinned_posts; delete from public.chat_messages;`);
await db.exec([...real, ...seeds].map((u) => `insert into auth.users (id) values ('${u}');`).join(''));
await db.exec(`delete from public.profiles`);
await put('profiles', [...real, ...seeds].map((u, i) => ({ id: u, username: `person_${i}`, display_name: i % 3 === 1 ? '' : `Person ${i}`, avatar_url: i % 2 ? `https://cdn.discordapp.com/${i}.png` : null, is_founder: u === ADMIN })));
await put('games', [['fw', 'live'], ['oot', 'live'], ['own', 'draft'], ['gone', 'archived']].map(([g, status]) => ({ id: g, title: g.toUpperCase(), status, preset: 'tactics-rpg' })));
await put('moderators', [{ profile_id: MOD, game_id: 'fw' }, { profile_id: MOD, game_id: 'gone' }, { profile_id: ARCH, game_id: null }, { profile_id: STARTER, game_id: 'own' }]);
await put('mutes', [{ profile_id: MUTED, game_id: null, reason: 'Testing' }]).catch(async () => {
  const cols = await q(`select column_name, is_nullable, column_default from information_schema.columns where table_name = 'mutes'`); console.log('mutes', cols); process.exit(1); });
for (const g of ['fw', 'oot', 'own', 'gone']) {
  await put('app_pages', [{ game_id: g, page_key: 'people', title: `People of ${g}`, short: 'People', position: 0 }]);
  await put('game_blocks', [{ game_id: g, block_key: 'units', page_key: 'people', type: 'characters', title: `Units of ${g}`, position: 0 }, { game_id: g, block_key: 'loose', page_key: null, type: 'characters', title: 'On no Page', position: 1 }]);
}
// Entries: 1 to 8 on a Page, 9 on none, 10 never published.
const games = ['fw', 'oot', 'own', 'gone'], gameOf = (n) => games[(n - 1) % 4];
await put('cards', Array.from({ length: 10 }, (_, i) => ({ id: card(i + 1), game_id: gameOf(i + 1), block_key: i === 8 ? 'loose' : 'units', slug: `thing-${i + 1}` })));
for (let n = 1; n <= 9; n++) await db.exec(`with r as (insert into public.card_revisions (card_id, content, summary) values ('${card(n)}', ${s({ name: `Thing ${n}`, ...(n % 3 === 0 ? { spoiler: true } : {}) })}, 'x') returning id) insert into public.card_pointers (card_id, channel, revision_id) select '${card(n)}', 'stable', id from r`);
// Updates: of an entry, a new one, a Block's setup, a suggested Block waiting and in, one removed, one on no Page.
const drafts = [['edit', 'open', card(1)], ['edit', 'open', null], ['setup', 'open', null], ['add_block', 'open', null], ['add_block', 'stable', null], ['edit', 'removed', null], ['edit', 'open', card(10)]];
await put('drafts', drafts.map(([action, status, c], i) => ({ id: draft(i + 1), game_id: 'fw', block_key: 'units', kind: 'fact', title: `Update ${i + 1}`, content: {}, author_id: P1, status, action, card_id: c })));

const topics = await q('select id, scope, game_id, key from public.chat_topics');
await put('chat_topics', [{ id: card(99), scope: 'game', game_id: 'fw', key: 'bosses', name: 'Bosses', position: 9, kind: 'help' }]);
const PLACES = [['game', 'fw'], ['game', 'fw'], ['game', 'oot'], ['game', 'own'], ['game', 'gone'], ['site', null], ['talk', null]];
const WORDS = ['Hello there', 'Second line too\n\nMore words', `Ask <@${P1}> about <#fw:card:${card(1)}>`, `<#oot:card:${card(2)}> and <#fw:card:${card(3)}> and <#gone:card:${card(4)}>`, `<@${seeds[0]}> was here`, `<#fw:block:units> then <#fw:card:nonsense>`];
const messages = [], of = new Map();
let next = 1000;
const say = (r) => { const m = { id: next++, kind: 'chat', attachments: roll(6) ? null : [{ path: 'fw/a.webp', w: 10, h: 10 }], spoiler: !roll(7), removed_at: roll(8) ? null : ago(1), body: pick(WORDS), author_id: roll(5) ? pick(real) : pick(seeds), ...r }; messages.push(m); return m; };
for (let i = 0; i < 160; i++) {
  const [scope, game_id] = pick(PLACES), h = 24 * 40 * dice() + 2;
  const topic = pick(topics.filter((t) => t.scope === scope && !t.game_id));
  const root = say({ scope, game_id, topic_id: topic.id, created_at: ago(h) });
  root.thread_key = `post:${root.id}`; root.body = `Title ${i} of ${topic.key}\n\n${root.body}`;
  of.set(root.id, root);
}
const posts = [...of.values()];
for (let i = 0; i < 700; i++) { const p = pick(posts.slice(0, 120)); say({ scope: p.scope, game_id: p.game_id, thread_key: p.thread_key, created_at: ago(24 * 20 * (1 - i / 700) * (roll(3) ? 1 : 0.5)), kind: roll(20) ? 'chat' : 'system' }); }
const SPOTS = [[null, null], ['block:units'], [`card:${card(1)}`], [`card:${card(5)}`], [`card:${card(9)}`], [`card:${card(10)}`], ...drafts.map((_, i) => [`draft:${draft(i + 1)}`]), ['block:loose'], ['block:nothing'], ['entry:units.thing-1'], [`card:${card(2)}`], [null, draft(2)], [null, draft(1)]];
for (let i = 0; i < 260; i++) { const [thread_key, linked_draft_id = null] = pick(SPOTS); say({ scope: 'game', game_id: 'fw', thread_key, linked_draft_id, created_at: ago(200 - i / 2), kind: roll(15) ? 'chat' : 'system', event: roll(25) ? null : { type: 'win', seed: 'true' } }); }
for (let i = 0; i < 30; i++) say({ scope: 'game', game_id: 'gone', thread_key: pick([null, `card:${card(4)}`, 'block:units']), created_at: ago(50 - i) });
await put('chat_messages', messages);
await put('chat_reactions', [...new Map(Array.from({ length: 500 }, () => ({ message_id: pick(messages).id, profile_id: pick([...real, ...seeds]), emoji: pick(['👍', '🔥']) })).map((r) => [Object.values(r).join(), r])).values()]);
const answers = posts.filter((_, i) => i % 5 === 0).flatMap((p) => { const r = messages.find((m) => m.thread_key === p.thread_key && m.id !== p.id); return r ? [{ post_id: p.id, message_id: r.id, game_id: p.game_id }] : []; });
await put('chat_answers', answers);
await put('pinned_posts', posts.filter((_, i) => i % 9 === 0).map((p, i) => ({ message_id: p.id, key: i % 2 ? `starter-${i}` : null, scope: p.scope, game_id: p.game_id, created_at: ago(i * 7 + 1), pinned_by: MOD, unpinned_at: i % 5 === 4 ? ago(1) : null })));
// Everybody follows, has posted in, left and been tagged in a bit of everything.
const spots = [...new Map(messages.map((m) => [[m.scope, m.game_id, m.thread_key].join('|'), { scope: m.scope, game_id: m.game_id, thread_key: m.thread_key }])).values()];
await put('chat_thread_marks', real.flatMap((who) => spots.filter(() => !roll(4)).map((p) => ({ profile_id: who, ...p, follow: pick(['self', 'auto', 'off', null]), posted: Boolean(roll(2)), last_read_id: 1000 + roll(next - 1000), updated_at: ago(roll(900)) }))));
// Two who surely follow an entry with every kind of message: its own, its update's, and its update's from before chats had names.
await db.exec(`delete from public.chat_thread_marks where thread_key = 'card:${card(1)}'`);
await put('chat_thread_marks', [STRANGER, ADMIN].map((who) => ({ profile_id: who, scope: 'game', game_id: 'fw', thread_key: `card:${card(1)}`, follow: 'self', posted: false, last_read_id: 1000, updated_at: ago(1) })));
await put('chat_mentions', real.flatMap((who) => messages.filter((m) => m.author_id !== who && !roll(14)).map((m) => ({ message_id: m.id, profile_id: who, why: pick(['tag', 'reply', 'reply', 'mods']), scope: m.scope, game_id: m.game_id, thread_key: m.thread_key, read_at: roll(3) ? ago(1) : null, created_at: m.created_at }))));
await put('chat_votes', [...new Map(Array.from({ length: 300 }, () => ({ message_id: pick(messages).id, profile_id: pick(real), value: pick([1, -1]) })).map((r) => [r.message_id + r.profile_id, r])).values()]);
await db.exec('set session_replication_role = origin; analyze;');

async function as(who, text) {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
async function refused(who, text, m) { try { await as(who, text); is(false, m + ': allowed'); } catch (e) { is(e.message.includes('permission denied'), m, e.message); } }
/** Rows as the site gets them: as JSON. */
const rows = async (who, text) => (await as(who, `select to_jsonb(t) as r from (${text}) t`)).map((x) => x.r);
const isSeed = (u) => u.startsWith('5eed0000-');

// 1. A forum's list, as it was read before ------------------------------------------------------------------------------------
const nameOf = (r) => (r ? r.display_name || r.username : null);
/** loadPosts of usePosts.ts, before this, with its limits: the latest 1000 words, the newest 200 posts, and 200 older ones spoken in last. Two things it did worse
 *  aren't copied: replies are counted from all of a thread's words (it counted only the ones it had loaded), and seen as a player, the made-up villagers' words are left out before those limits. */
async function listBefore(who, scope, game, days, player) {
  const one = ['game', 'site', 'talk'].includes(scope);
  const place = one ? `m.scope = '${scope}'${game ? ` and m.game_id = '${game}'` : ''}` : scope === 'games' ? `m.scope = 'game'` : scope === 'elsewhere' ? `m.scope in ('game', 'site')` : 'true';
  const words = (await rows(who, `select m.id, m.thread_key, m.created_at, m.author_id, p.username, p.display_name from public.chat_messages m left join public.profiles p on p.id = m.author_id where ${place} and m.thread_key like 'post:%' and m.removed_at is null order by m.id desc`)).filter((r) => !player || !isSeed(r.author_id));
  const root = `select m.id, m.body, m.spoiler, m.created_at, m.author_id, m.scope, m.game_id, to_jsonb(p) as author,
    (select jsonb_build_object('key', t.key, 'name', t.name, 'kind', t.kind) from public.chat_topics t where t.id = m.topic_id) as topic,
    (select count(*)::int from public.chat_reactions r where r.message_id = m.id) as reactions, (select a.message_id from public.chat_answers a where a.post_id = m.id ${player ? `and not exists (select 1 from public.chat_messages o where o.id = a.message_id and o.author_id::text like '5eed0000-%')` : ''}) as answer
    from public.chat_messages m left join public.profiles p on p.id = m.author_id where ${place} and m.removed_at is null`;
  const pins = one ? await rows(who, `select message_id, created_at, key from public.pinned_posts where scope = '${scope}' and game_id is not distinct from ${s(game)}`) : [];
  const since = days ? Date.now() - days * 86400000 : 0, hide = player ? `and m.author_id::text not like '5eed0000-%'` : '';
  const newest = days ? [] : await rows(who, `${root} ${hide} and m.topic_id is not null order by m.id desc limit 200`), have = new Set(newest.map((r) => String(r.id)));
  const spoken = words.filter((w) => Date.parse(w.created_at) >= since).slice(0, 1000).filter((w) => scope !== 'elsewhere' || `post:${w.id}` !== w.thread_key).map((w) => w.thread_key.slice(5));
  const wanted = [...new Set([...[...new Set(spoken)].filter((i) => !have.has(i)).slice(0, 200), ...pins.map((p) => String(p.message_id))])];
  const found = [...newest, ...(wanted.length ? await rows(who, `${root} and m.id in (${wanted.join()})`) : [])];
  return [...new Map(found.map((r) => [r.id, r])).values()].filter((r) => !player || !isSeed(r.author_id)).map((r) => {
    const said = words.filter((w) => w.thread_key === `post:${r.id}` && w.id !== r.id), pin = pins.find((p) => p.message_id === r.id);
    return {
      id: r.id, body: r.body, spoiler: r.spoiler, created_at: r.created_at, scope: r.scope, game_id: r.game_id, topic: r.topic,
      author: { id: r.author_id, username: r.author?.username ?? null, display_name: r.author?.display_name ?? null, avatar_url: r.author?.avatar_url ?? null },
      replies: said.length, last_at: said[0]?.created_at ?? r.created_at, last_by: nameOf(said[0]), reactions: r.reactions,
      pinned_at: pin?.created_at ?? null, starter: Boolean(pin?.key), answered: r.answer !== null,
    };
  }).sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at) || b.id - a.id);
}
const list = async (who, scope, game = null, days = null, player = false) => (await as(who, `select public.forum_list(${s(scope)}, ${s(game)}, ${s(days)}, ${player}) as r`))[0].r;
const PEOPLE = [[null, 'a visitor'], [STRANGER, 'a stranger'], [MUTED, 'a muted villager'], [MOD, "a game's moderator"], [STARTER, "a new game's starter"], [ARCH, 'an ArchMod'], [ADMIN, 'the Admin']];
const SETS = [['game', 'fw'], ['game', 'oot'], ['game', 'own'], ['game', 'gone'], ['site'], ['talk'], ['games'], ['games', null, null, true], ['everywhere', null, 14], ['elsewhere', null, 14], ['game', 'fw', null, true], ['everywhere', null, 14, true], ['elsewhere', null, 14, true], ['game', 'fw', 7, true]];
const seen = new Map();
for (const [who, name] of PEOPLE) {
  const wrong = [];
  let total = 0;
  for (const [scope, game = null, days = null, player = false] of SETS) {
    const now = await list(who, scope, game, days, player), was = await listBefore(who, scope, game, days, player), label = [scope, game, days, player && 'as a player'].filter(Boolean).join(' ');
    seen.set(`${name}|${label}`, now); total += now.posts.length;
    if (!isDeepStrictEqual(now.posts, was)) wrong.push({ label, ...differs(now.posts, was) });
    const topicsWas = ['game', 'site', 'talk'].includes(scope) ? await rows(who, `select id, key, name from public.chat_topics where scope = '${scope}' and (game_id is null or game_id = ${s(game)}) order by position, name`) : [];
    if (!isDeepStrictEqual(now.topics, topicsWas)) wrong.push({ label, topics: now.topics });
    // The entries its posts tag, by the names they have now.
    const ids = [...new Set(now.posts.filter((p) => !p.spoiler).flatMap((p) => [...p.body.matchAll(/<#[a-z0-9-]+:card:([0-9a-f-]{36})>/g)].map((m) => m[1])))];
    const names = ids.length ? await rows(who, `select c.game_id as game, c.id as card, v.content ->> 'name' as name, coalesce(v.content -> 'spoiler', 'false') as spoiler from public.card_pointers cp join public.cards c on c.id = cp.card_id join public.card_revisions v on v.id = cp.revision_id where cp.channel = 'stable' and c.id in (${ids.map(s).join()}) order by c.id`) : [];
    if (!isDeepStrictEqual([...now.names].sort((a, b) => a.card.localeCompare(b.card)), names)) wrong.push({ label, names: now.names, was: names });
  }
  is(!wrong.length && total > 100, `${name}: every forum's list is what the separate reads gave (${SETS.length} lists, ${total} posts)`, wrong[0]);
}

// Seen as a player, a post only a made-up villager spoke in lately isn't one that was spoken in lately.
const quiet = posts.find((p) => p.scope === 'game' && p.game_id === 'fw' && !p.removed_at && !isSeed(p.author_id) && !messages.some((m) => m.thread_key === p.thread_key && m.id !== p.id));
await put('chat_messages', [{ id: 900000, scope: 'game', game_id: 'fw', thread_key: quiet.thread_key, kind: 'chat', body: 'Made up', author_id: seeds[0], created_at: ago(1), spoiler: false }]);
await db.exec(`update public.chat_messages set created_at = now() - interval '30 days' where id = ${quiet.id}`);
for (const scope of ['everywhere', 'elsewhere']) {
  const has = async (player) => (await list(ADMIN, scope, null, 14, player)).posts.some((p) => p.id === quiet.id);
  is(await has(false) && !await has(true), `${scope}, 14 days: a post only a made-up villager answered is there for staff, and not as a player sees it`);
}
await db.exec(`delete from public.chat_messages where id = 900000; update public.chat_messages set created_at = '${quiet.created_at}' where id = ${quiet.id}`);

// Nor is a best answer of theirs an answer: a player isn't given it.
await db.exec(`set session_replication_role = replica; delete from public.chat_answers where post_id = ${quiet.id}`);
for (const [n, by, sees] of [[900001, seeds[0], false], [900002, P1, true]]) {
  await put('chat_messages', [{ id: n, scope: 'game', game_id: 'fw', thread_key: quiet.thread_key, kind: 'chat', body: 'Best', author_id: by, created_at: ago(1), spoiler: false }]);
  await put('chat_answers', [{ post_id: quiet.id, message_id: n, game_id: 'fw' }]);
  const said = async (player) => (await list(ADMIN, 'game', 'fw', null, player)).posts.find((p) => p.id === quiet.id).answered;
  is(await said(false) === true && await said(true) === sees, sees ? 'a villager\'s best answer is one for everybody' : 'a made-up villager\'s best answer is one for staff, and not as a player sees it');
  await db.exec(`delete from public.chat_answers where post_id = ${quiet.id}; delete from public.chat_messages where id = ${n}`);
}
await put('chat_answers', answers.filter((a) => a.post_id === quiet.id));
await db.exec('set session_replication_role = origin');

// What must never be in it, said plainly, whatever the old reads did.
const gone = new Set(messages.filter((m) => m.removed_at).map((m) => m.id)), made = new Set(messages.filter((m) => isSeed(m.author_id)).map((m) => m.id));
/** Every list they were given as themselves. */
const all = (name) => [...seen].filter(([k]) => k.startsWith(name + '|') && !k.endsWith('as a player')).flatMap(([, v]) => v.posts);
is(gone.size > 50 && PEOPLE.every(([, name]) => !all(name).some((p) => gone.has(p.id))), 'nobody is given a removed post, moderators included');
const shown = (m) => !m.removed_at, repliesOf = (p, ok) => messages.filter((m) => m.thread_key === `post:${p.id}` && m.id !== p.id && shown(m) && ok(m)).length;
is(all('an ArchMod').every((p) => p.replies === repliesOf(p, () => true)) && all('an ArchMod').some((p) => messages.some((m) => m.thread_key === `post:${p.id}` && !shown(m))), 'nor told of a removed reply, in its count or as the last to speak');
for (const name of ['a visitor', 'a stranger', 'a muted villager', "a game's moderator", "a new game's starter"]) {
  const l = all(name);
  is(!l.some((p) => made.has(p.id) || isSeed(p.author.id)) && l.every((p) => p.replies === repliesOf(p, (m) => !isSeed(m.author_id))), `${name} is told nothing of the made-up villagers, not even by a count`);
}
is(all('the Admin').some((p) => made.has(p.id)) && !seen.get('the Admin|game fw as a player').posts.some((p) => made.has(p.id)) && seen.get('the Admin|game fw as a player').posts.every((p) => p.replies === repliesOf(p, (m) => !isSeed(m.author_id))), 'staff are, unless they look as a player does');
is(['a visitor', 'a stranger', 'a muted villager', "a new game's starter"].every((n) => !all(n).some((p) => p.game_id === 'gone')) && seen.get('a visitor|game gone').posts.length === 0, 'a game taken down has no posts, for those who can\'t read the game');
is(all("a game's moderator").some((p) => p.game_id === 'gone') && all('an ArchMod').some((p) => p.game_id === 'gone'), '...and keeps them for its moderators and the ArchMods, as its chats do');
is(isDeepStrictEqual(seen.get('a stranger|game fw'), seen.get('a muted villager|game fw')) && isDeepStrictEqual(seen.get('a visitor|game fw'), seen.get('a stranger|game fw')), 'nothing in it is about who asks: a visitor, a stranger and a muted villager get the same answer');
is(!/vote|agree|mine/.test(JSON.stringify(seen.get('a stranger|game fw').posts.map((p) => Object.keys(p)))), 'votes aren\'t in it');
const odd = [['moon'], ['game'], ['game', 'nope'], [null], ['site', "x'; drop table chat_votes; --"]];
const oddly = []; for (const [a, b = null] of odd) oddly.push((await list(null, a, b)).posts.length);
is(oddly.slice(0, 4).every((n) => n === 0) && oddly[4] === seen.get('a visitor|site').posts.length, 'a place that isn\'t there is an empty list', oddly);

// 2. Yours, as it was read before ------------------------------------------------------------------------------------------------
const keyOf = (c) => [c.scope, c.game_id, c.thread_key].join('|');
/** loadYourChats of your-chats.ts and listChats of my-chats.ts, before this. */
async function yoursBefore(who) {
  const chats = await rows(who, 'select * from public.my_chats_before(200)');
  const tags = (await rows(who, `select message_id, why, scope, game_id, thread_key, read_at, created_at from public.chat_mentions where profile_id = '${who}' order by message_id desc limit 200`)).map((m) => ({ ...m, tag: m.why !== 'reply' }));
  const by = Map.groupBy(tags, keyOf), out = [];
  const told = (l) => { const f = l.filter((m) => !m.read_at); return { fresh: f.length, tagged: f.some((m) => m.tag), fresh_from: f.length ? Math.min(...f.map((m) => m.message_id)) : null }; };
  for (const c of chats) { out.push({ ...c, ...told(by.get(keyOf(c)) ?? []) }); by.delete(keyOf(c)); }
  for (const l of by.values()) {
    if (!l.some((m) => m.tag || !m.read_at)) continue;
    const [m] = l, [n] = await rows(who, `select id, created_at from public.chat_thread_rows('${m.scope}', ${s(m.game_id)}, ${s(m.thread_key)}) where removed_at is null order by id desc limit 1`);
    out.push({ scope: m.scope, game_id: m.game_id, thread_key: m.thread_key, follow: null, posted: false, last_read_id: 0, unread: 0, last_id: n?.id ?? m.message_id, last_at: null, ...told(l) });
  }
  for (const c of out) {
    const key = c.thread_key ?? '', [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    c.looked = ['card', 'draft', 'block'].includes(kind);
    const block = async (k) => (await rows(who, `select b.title, p.title as page from public.game_blocks b join public.app_pages p on p.game_id = b.game_id and p.page_key = b.page_key where b.game_id = ${s(c.game_id)} and b.block_key = ${s(k)}`))[0];
    const thing = async (kind, rest) => {
      if (kind === 'block') { const b = await block(rest); return b ? { home: `block:${rest}`, title: b.title, page: b.page } : null; }
      if (kind === 'card') {
        const [e] = await rows(who, `select v.content ->> 'name' as name, c.block_key from public.card_pointers cp join public.cards c on c.id = cp.card_id join public.card_revisions v on v.id = cp.revision_id where cp.channel = 'stable' and c.game_id = ${s(c.game_id)} and c.id = '${rest}'`);
        const b = e && await block(e.block_key);
        return b ? { home: `card:${rest}`, title: e.name, page: b.page } : null;
      }
      const [d] = await rows(who, `select * from public.drafts where id = '${rest}' and game_id = ${s(c.game_id)}`);
      if (!d || d.status === 'removed') return null;
      if (d.card_id) return thing('card', d.card_id);
      if (d.action === 'setup' || (['add_block', 'add_page'].includes(d.action) && d.status === 'stable')) return thing('block', d.block_key);
      return { home: key, title: d.title, page: d.action === 'edit' ? (await block(d.block_key))?.page ?? null : null };
    };
    Object.assign(c, { home: null, title: null, page: null }, c.looked ? await thing(kind, rest) : {});
    const [root] = kind === 'post' ? await rows(who, `select m.body, (select jsonb_build_object('key', t.key, 'name', t.name) from public.chat_topics t where t.id = m.topic_id) as topic from public.chat_messages m where m.id = ${rest} and m.removed_at is null`) : [];
    c.root = root ?? null;
    const [w] = c.last_id ? await rows(who, `select m.body, m.spoiler, m.kind, coalesce(jsonb_array_length(m.attachments), 0) as pictures, p.username, p.display_name from public.chat_messages m left join public.profiles p on p.id = m.author_id where m.id = ${c.last_id} and m.removed_at is null`) : [];
    c.last = w ? { body: w.body, spoiler: w.spoiler, kind: w.kind, pictures: w.pictures, by: nameOf(w) } : null;
    const inIt = (re) => (w && !w.spoiler ? [...w.body.matchAll(re)].map((m) => m[1]) : []);
    const cards = inIt(/<#[a-z0-9-]+:card:([0-9a-f-]{36})>/g), people = inIt(/<@([0-9a-f-]{36})>/g);
    c.names = {
      cards: cards.length ? await rows(who, `select c.game_id as game, c.id as card, v.content ->> 'name' as name, coalesce(v.content -> 'spoiler', 'false') as spoiler from public.card_pointers cp join public.cards c on c.id = cp.card_id join public.card_revisions v on v.id = cp.revision_id where cp.channel = 'stable' and c.id in (${cards.map(s).join()}) order by c.id`) : [],
      people: people.length ? await rows(who, `select id, username, display_name from public.profiles where id in (${people.map(s).join()}) order by id`) : [],
    };
  }
  return out;
}
const tidy = (l) => l.map((c) => ({ ...c, names: { cards: [...c.names?.cards ?? []].sort((a, b) => a.card.localeCompare(b.card)), people: [...c.names?.people ?? []].sort((a, b) => a.id.localeCompare(b.id)) } })).sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
for (const [who, name] of PEOPLE.slice(1)) {
  const now = await rows(who, 'select * from public.my_chats(200)'), was = await yoursBefore(who);
  // When a chat you're only tagged in was last spoken in is new: the site put its newest message's time there itself.
  const only = new Set(was.filter((c) => c.follow === null && !c.posted).map(keyOf));
  same(tidy(now).map((c) => ({ ...c, last_at: only.has(keyOf(c)) ? null : c.last_at })), tidy(was), `${name}: Yours is what the separate reads gave, ${only.size} only tagged in`);
  const times = now.map((c) => c.last_at && Date.parse(c.last_at)).filter(Boolean);
  is(now.length > 20 && only.size > 2 && times.every((t, i) => !i || times[i - 1] >= t), '...newest first', times.slice(0, 5));
  is(!now.some((c) => gone.has(c.last_id) && c.last) && !now.some((c) => c.root && gone.has(Number(c.thread_key.slice(5)))), '...with nothing removed in it');
}
/** The 5 that get in, in the order they came. */
const given = (l) => { const to = new Set([...l.filter((c) => c.fresh), ...l.filter((c) => !c.fresh)].slice(0, 5)); return l.filter((c) => to.has(c)); };
// Asked for 5: every chat of theirs is in the running, but only 5 they're just tagged in, unread first and then the newest tag.
for (const who of [P1, MOD, ADMIN]) {
  const told = await q(`select scope, game_id, thread_key, max(message_id) as last, bool_or(read_at is null) as fresh from (select * from public.chat_mentions where profile_id = '${who}' order by message_id desc limit 200) t group by 1, 2, 3`);
  const tag = new Map(told.map((r) => [keyOf(r), r])), every = await rows(who, 'select * from public.my_chats(200)'), tagOnly = (c) => c.follow === null && !c.posted;
  const first = new Set(every.filter(tagOnly).sort((a, b) => Number(tag.get(keyOf(b)).fresh) - Number(tag.get(keyOf(a)).fresh) || tag.get(keyOf(b)).last - tag.get(keyOf(a)).last).slice(0, 5).map(keyOf));
  same(await rows(who, 'select * from public.my_chats(5)'), given(every.filter((c) => !tagOnly(c) || first.has(keyOf(c)))), `asked for 5, it gives the 5 newest, unread tags before the rest, of all theirs and 5 of ${every.filter(tagOnly).length} only tagged in`);
}
const strangers = await rows(STRANGER, 'select * from public.my_chats(200)');
is(!strangers.some((c) => JSON.stringify(c).includes('5eed0000')&& c.names?.people.some((p) => isSeed(p.id))) && strangers.every((c) => !c.last_id || !made.has(c.last_id) || !c.last), 'a stranger is given no made-up villager\'s words or name');
is(strangers.filter((c) => c.game_id === 'gone').every((c) => !c.last && !c.root), 'nor what was said in a game taken down');

// 3. Who may ask, and what it changes -----------------------------------------------------------------------------------------
await refused(null, 'select * from public.my_chats(5)', 'a visitor has no Yours to ask for');
const counts = async () => JSON.stringify(await q(`select (select count(*) from public.chat_messages) as m, (select md5(string_agg(t::text, '' order by t.id)) from public.chat_thread_marks t) as marks, (select count(*) from public.chat_mentions where read_at is null) as tags`));
const had = await counts();
await list(MOD, 'game', 'fw'); await rows(MOD, 'select * from public.my_chats(60)');
is(await counts() === had, 'reading changes nothing');

// 4. Past every limit -------------------------------------------------------------------------------------------------------------
// In each place: old posts, then 220 newer ones (more than the newest 200), then words. 'words': 300 in the first 50 old posts, then over 1000 in the next 50, so
// only those 50 may come back. 'spoken': words in 300 old posts within the last 1000, so only the 200 spoken in last may.
await db.exec('set session_replication_role = replica; delete from public.pinned_posts');
await put('games', ['big-spoken', 'big-words'].map((g) => ({ id: g, title: g, status: 'live', preset: 'tactics-rpg' })));
let at = 1_000_000;
const late = new Map();
for (const [scope, game_id, kind] of [['talk', null, 'words'], ['site', null, 'spoken'], ['game', 'big-spoken', 'spoken'], ['game', 'big-words', 'words']]) {
  const topic_id = topics.find((t) => t.scope === scope && !t.game_id).id, made = [], who = () => (roll(4) ? pick(real) : pick(seeds));
  const add = (r) => { const m = { id: at, scope, game_id, kind: 'chat', body: `Words ${at}`, author_id: who(), spoiler: false, created_at: new Date(Date.now() - 86400000 * 9 + (at - 1_000_000) * 60000).toISOString(), ...r }; at++; made.push(m); return m; };
  const post = () => { const m = add({ topic_id }); m.thread_key = `post:${m.id}`; return m; };
  const older = Array.from({ length: 300 }, post); for (let i = 0; i < 220; i++) post();
  const mixed = (l) => l.map((p) => [dice(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  const answer = (l) => mixed(l).forEach((p) => add({ thread_key: p.thread_key }));
  if (kind === 'words') { for (let i = 0; i < 6; i++) answer(older.slice(0, 50)); for (let i = 0; i < 30; i++) answer(older.slice(50, 100)); } else for (let i = 0; i < 3; i++) answer(older);
  await put('chat_messages', made);
  late.set(game_id ?? scope, kind);
}
await db.exec('set session_replication_role = origin; analyze public.chat_messages');
const sizes = {};
for (const [who, name] of [[null, 'a visitor'], [ADMIN, 'the Admin']]) {
  const wrong = [];
  for (const [scope, game = null, days = null, player = false] of [['game', 'big-words'], ['game', 'big-spoken'], ['site'], ['talk'], ['games'], ['everywhere'], ['everywhere', null, 14], ['elsewhere', null, 14], ['game', 'big-words', 14], ['site', null, null, true], ['games', null, null, true], ['everywhere', null, 14, true], ['elsewhere', null, 14, true]]) {
    const now = (await list(who, scope, game, days, player)).posts, was = await listBefore(who, scope, game, days, player), label = [scope, game, days, player && 'as a player'].filter(Boolean).join(' ');
    if (who) sizes[label] = now.length;
    if (!isDeepStrictEqual(now, was)) wrong.push({ label, ...differs(now, was) });
  }
  is(!wrong.length, `${name}: past the limits too, each list is what the separate reads gave`, wrong[0]);
}
is(sizes['game big-spoken'] === 400 && sizes.site === 400, 'never more than the newest 200 and the 200 spoken in last', sizes);
is(sizes['game big-words'] < 260 && sizes.talk < 260, '...nor one whose latest word is past the last 1000', sizes);

// Somebody tagged in more chats than they asked for, and in more than the 200 tags that are looked at.
await db.exec(`set session_replication_role = replica; insert into auth.users (id) values ('${id(50)}'); insert into public.profiles (id, username, display_name) values ('${id(50)}', 'person_50', 'Called');
  insert into public.chat_mentions (message_id, profile_id, why, scope, game_id, thread_key, created_at, read_at)
  select m.id, '${id(50)}', 'mods', m.scope, m.game_id, m.thread_key, m.created_at, case when m.id % 10 > 0 then now() end from public.chat_messages m
  where m.game_id = 'big-spoken' and m.topic_id is not null and m.removed_at is null order by m.id limit 300; set session_replication_role = origin;`);
const called = await rows(id(50), 'select * from public.my_chats(60)'), looked = await q(`select thread_key, read_at is null as fresh from public.chat_mentions where profile_id = '${id(50)}' order by message_id desc limit 200`);
const due = [...looked.filter((r) => r.fresh), ...looked.filter((r) => !r.fresh)].slice(0, 60).map((r) => r.thread_key).sort();
// The same person follows 70 chats busier than the ones that call them.
await db.exec(`set session_replication_role = replica; insert into public.chat_thread_marks (profile_id, scope, game_id, thread_key, follow, posted, last_read_id)
  select '${id(50)}', m.scope, m.game_id, m.thread_key, 'self', false, 99999999 from public.chat_messages m where m.game_id = 'big-words' and m.topic_id is not null and m.author_id::text not like '5eed0000-%' order by m.id desc limit 70; set session_replication_role = origin;`);
const busy = await rows(id(50), 'select * from public.my_chats(60)'), unread = looked.filter((r) => r.fresh).length, times = busy.map((c) => Date.parse(c.last_at));
is(unread > 5 && busy.length === 60 && busy.filter((c) => c.fresh).length === unread && times.every((t, i) => !i || times[i - 1] >= t), `following 70 busier chats, all ${unread} with an unread tag still get in, and the list is newest first`, busy.map((c) => [c.fresh, c.last_at]));
is(called.length === 60 && isDeepStrictEqual(called.map((c) => c.thread_key).sort(), due), 'called into 300 chats and asking for 60: the unread ones, then the newest', { now: called.length, due: due.length });

// 5. The limits' SQL, run again ------------------------------------------------------------------------------------------------------
const limits = files.find((f) => f.includes('20261220100000_limits'));
await run(limits);
await refused(null, `select public.forum_list('site')`, 'running limits.sql again closes the lists to visitors, as the SQL\'s header says');
await run(mine);
is((await list(null, 'site')).posts.length > 200, '...and running this again after it opens them');
