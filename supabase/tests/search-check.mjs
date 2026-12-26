// Checks 20261231500000_search.sql (Build 41): one search across every chat finds words inside replies, half words, plain forms
// and "#" names; and never a removed message, a made-up one (but for staff), a spoiler, or anything private, whoever asks.
// 20261231800000_closest_matches.sql runs on top throughout: everything still holds, and a search no message has every word of
// finds the closest ones, never more than the full search may.
// Usage: node supabase/tests/search-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.endsWith('_search.sql')), closest = files.find((f) => f.endsWith('_closest_matches.sql'));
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
const q = async (text) => (await db.query(text)).rows;
const rules = () => q(`select tablename, policyname, qual, with_check, roles::text from pg_policies order by 1, 2`);
const was = JSON.stringify(await rules());
await run(mine); await run(mine);
const both = async () => { await run(mine); await run(closest); };
await both(); await run(closest);
is(JSON.stringify(await rules()) === was, 'nor do the closest matches change one');
is(JSON.stringify(await rules()) === was, 'no table rule changes');
const readout = async () => Object.values((await q(read(mine).split('-- 4. Readout')[1].replace(/^[^\n]*\n/, '')))[0]);
is((await readout()).every((v) => v === true), 'the SQL runs twice, and its readout says true on every line', await readout());

const readout2 = async () => Object.values((await q(read(closest).split('-- 4. Readout')[1].replace(/^[^\n]*\n/, '')))[0]);
is((await readout2()).every((v) => v === true), 'and so says theirs', await readout2());

const id = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const [ANA, BO, MOD, VIL, NEW] = [1, 2, 3, 4, 5].map(id), SEED = '5eed0000-0000-4000-8000-000000000001';
const [SWORD, EPONA, GANON, GONE] = [21, 22, 23, 24].map(id);
for (const u of [ANA, BO, MOD, VIL, NEW, SEED]) await db.exec(`insert into auth.users (id) values ('${u}')`);
await db.exec(`delete from public.games;
  insert into public.games (id, title, status, preset) values ('oot', 'Ocarina of Time', 'live', 'adventure'), ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('wip', 'Half built', 'draft', 'adventure');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', 'oot'), ('${VIL}', null);
  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('oot', 'items', 'Items', 'Items', 'Sword', 'sky', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('oot', 'swords', 'Blades and swords', 'items', 'items');`);
for (const [card, slug, content, live] of [[SWORD, 'kokiri-sword', { name: 'Kokiri Sword' }, true], [EPONA, 'epona', { name: 'Epona' }, true],
  [GANON, 'ganon', { name: 'Ganon', spoiler: true }, true], [GONE, 'old-boot', { name: 'Old Boot' }, false]]) {
  await db.exec(`insert into public.cards (id, game_id, block_key, slug) values ('${card}', 'oot', 'swords', '${slug}');
    with r as (insert into public.card_revisions (card_id, content, summary) values ('${card}', '${JSON.stringify(content)}', 'new') returning id)
    insert into public.card_pointers (card_id, channel, revision_id) select '${card}', 'stable', id from r where ${live}`);
}
async function as(who, text) {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', false)`);
  try { return (await db.query(text)).rows; } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`); }
}
const s = (x) => (x === null ? 'null' : `'${String(x).replace(/'/g, "''")}'`);
// Real people write through the site's own rules; a made-up villager only ever as the owner.
async function say(who, body, { topic = null, thread = null, game = 'oot', scope = 'game', spoiler = false, draft = null } = {}) {
  const text = `insert into public.chat_messages (scope, game_id, author_id, body, thread_key, linked_draft_id, spoiler, topic_id) values (${s(scope)}, ${s(scope === 'game' ? game : null)}, '${who}', ${s(body)}, ${s(thread)}, ${s(draft)}, ${spoiler},
    (select id from public.chat_topics where scope = ${s(scope)} and key = ${s(topic)} and game_id is null)) returning id`;
  // Each a while after the last, so the site's own limit on messages a minute doesn't stop the test.
  await db.exec(`update public.chat_messages set created_at = created_at - interval '1 hour'`);
  return Number((who === SEED ? await q(text) : await as(who, text))[0].id);
}
const find = (words, opts = {}, who = null, fn = 'search_chats') => as(who, `select * from public.${fn}(${[`p_words => ${s(words)}`,
  ...Object.entries(opts).map(([k, v]) => `p_${k} => ${Array.isArray(v) ? `array[${v.map(s)}]::text[]` : typeof v === 'boolean' ? v : s(v)}`)].join(', ')})`);
const ids = async (...a) => (await find(...a)).map((r) => Number(r.id));
const near = async (words, opts, who) => (await find(words, opts, who, 'search_chats_close')).map((r) => Number(r.id));
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const NOBODY = [];
const refused = async (who, text, m) => { try { await as(who, text); is(false, m + ': allowed'); } catch (e) { is(/permission denied|row-level security/.test(e.message), m, e.message); } };

// 1. Finding ------------------------------------------------------------------------------------------------------------------
const post = await say(ANA, 'Where is the first blade?\n\nI looked behind the waterfall.', { topic: 'help' });
const reply = await say(BO, "Crawl through the hole, the giant's chest has it. Pokémon fans know secret passages!", { thread: `post:${post}` });
const other = await say(BO, 'Nothing to see', { thread: `post:${post}` });
let r = await find('passage');
is(r.length === 1 && Number(r[0].id) === reply && r[0].thread_key === `post:${post}` && r[0].about === 'Where is the first blade?' && r[0].topic_name === 'Help' && r[0].author_id === BO, 'a word inside a reply finds that reply, with its post and topic', r);
is(same(await ids('passa'), [reply]) && same(await ids('chests'), [reply]) && same(await ids('giants chest'), [reply]) && same(await ids('pokemon'), [reply]), 'half a word, a plural, no apostrophe and no accent all find it');
is(same(await ids('waterfall blade'), [post]) && same(await ids('waterfall crawl'), NOBODY), 'every word has to be in one message');
is((await ids("'; drop table x; -- ( & | ! :* \\ ")).length === 0 && (await ids('')).length === 0 && (await ids('a')).length === 0 && (await ids(null)).length === 0 && (await ids('!!!')).length === 0, 'odd signs, one letter or nothing: no answer and no error');
const named = await say(ANA, `I like <#oot:card:${SWORD}> and <@${BO}>`), block = await say(ANA, 'All of <#oot:block:swords> are good', { game: 'fw' });
is(same(await ids('kokiri'), [named]) && same(await ids('blades'), [block, post].filter((x) => x !== post).concat(post)), 'a "#" name finds the message, an entry\'s and a Block\'s', await ids('blades'));
is(same(await ids(SWORD.slice(0, 8)), NOBODY) && same(await ids('oot'), NOBODY), 'the code behind a "#" or "@" isn\'t words');
await say(ANA, 'See https://example.com/zebra');
is(same(await ids('zebra'), NOBODY), 'nor is an address');
const about = await say(BO, 'She runs like lightning', { thread: `card:${EPONA}` });
r = await find('lightning');
is(r[0]?.about === 'Epona' && r[0].thread_key === `card:${EPONA}`, 'a message in an entry\'s chat says which entry', r);
const main = await say(BO, 'lightning strikes the Workshop');
is((await find('strikes'))[0].thread_key === null, 'the Workshop\'s own chat has no thread');
const draft = (await as(ANA, `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('oot', 'swords', 'fact', 'Biggoron Sword', '{"name":"Biggoron Sword"}', '${ANA}') returning id`))[0].id;
await say(BO, 'forged in fire', { thread: `draft:${draft}` });
r = await find('forged');
is(r[0]?.about === 'Biggoron Sword' && r[0].thread_key === `draft:${draft}`, 'a waiting entry\'s chat has its name', r);
await db.exec(`update public.drafts set card_id = '${SWORD}' where id = '${draft}'`);
is((await find('forged'))[0]?.thread_key === `card:${SWORD}`, 'and once it\'s in the app, it\'s its entry\'s chat');
const setup = (await as(ANA, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action) values ('oot', 'swords', 'fact', 'Set up', '{"name":"x"}', '${ANA}', 'setup') returning id`).catch(async () =>
  q(`insert into public.drafts (game_id, block_key, kind, title, content, author_id, action) values ('oot', 'swords', 'fact', 'Set up', '{"name":"x"}', '${ANA}', 'setup') returning id`)))[0].id;
await say(BO, 'columns look tidy', { draft: setup });
is((await find('columns'))[0]?.thread_key === 'block:swords', 'a setup\'s talk is its Block\'s');
await db.exec(`insert into public.chat_messages (game_id, author_id, body, kind, event) values ('oot', '${ANA}', 'systemnote published', 'system', '{"type":"published"}')`);
is(same(await ids('systemnote'), NOBODY), 'the Village\'s own lines aren\'t found');

// 1b. The closest, when no message has every word -----------------------------------------------------------------------------
const temple = await say(ANA, 'Water Temple: I have drained it\n\nWhere is the small key?', { topic: 'help' }), tunic = await say(BO, 'The Goron one sells for a lot, that tunic'), water = await say(BO, 'water is wet');
for (const words of ['stuck in water temple', 'through the water temple', 'beat water temple boss']) is(same(await ids(words), NOBODY) && same(await near(words), [temple]), `"${words}" finds the Water Temple post, not every "water"`, await near(words));
is(same(await near('goron tunic price'), [tunic]), '"goron tunic price" finds the tunic\'s');
is(same(await near('water zyzzyva'), [temple, water, post]) && same(await near('zyzzyva'), NOBODY) && same(await near('zyzzyva quokka'), NOBODY) && same(await near('water quokka zyzzyva'), NOBODY), 'one of two will do; one of three, or none, won\'t');
is(same(await near('kokiri zyzzyva'), [named]) && same(await near("'; ( & | ! :* \\ ''"), NOBODY) && same(await near(null), NOBODY), 'a "#" name counts, and odd signs are no error');

// 2. Order and filters --------------------------------------------------------------------------------------------------------
const site = await say(BO, 'lightning on the site', { scope: 'site', topic: 'general' }), fw = await say(BO, 'lightning in the Weave', { game: 'fw' });
is((await ids('lightning', { here: 'oot' })).join() === [main, about, fw, site].join(), 'the game you\'re in first, then the newest', await ids('lightning', { here: 'oot' }));
is((await ids('lightning', { here: '_site' }))[0] === site, 'or the site forum');
is(same(await ids('lightning', { only: 'fw' }), [fw]) && same(await ids('lightning', { only: '_site' }), [site]), 'one place only');
await as(ANA, `select public.mark_best_answer(${reply})`);
is(same(await ids('blade', { answered: true }), [post]) && same(await ids('crawl', { answered: true }), [reply]) && same(await ids('lightning', { answered: true }), NOBODY) && same(await ids('nothing', { answered: true }), NOBODY), 'Answered: the post that has a best answer, and the answer');
r = (await find('crawl'))[0];
is(r.best === true && r.answered === true && (await find('blade')).find((x) => Number(x.id) === post).best === false, 'and says which is which');
await say(ANA, 'We crawl again');
is((await ids('crawl'))[0] === reply, 'a best answer comes before newer messages');
is(same(await ids('good', { things: true }), [block]) && same(await ids('lightning', { things: true }), NOBODY), 'Has a card: only messages with a "#" card');
is(same(await ids('lightning', { from: ANA }), NOBODY) && (await ids('lightning', { from: BO })).length === 4, 'From someone: only theirs');

// 3. Spoilers -----------------------------------------------------------------------------------------------------------------
const hidden = await say(BO, 'the villain is quetzal', { spoiler: true });
const sp = await say(ANA, 'About the ending\n\nquetzal wins', { topic: 'story', spoiler: true }), under = await say(BO, 'I never saw marmoset coming', { thread: `post:${sp}` });
is(same(await ids('quetzal'), NOBODY) && same(await ids('quetzal', { open: ['oot'] }), NOBODY), 'a hidden message\'s words find nothing, with spoilers showing or not', [hidden]);
r = await find('ending');
is(Number(r[0]?.id) === sp && r[0].spoiler && !r[0].body.includes('quetzal'), 'a spoiler post is found by its title, and its words don\'t come with it', r);
is(same(await ids('marmoset'), NOBODY) && same(await ids('marmoset', { open: ['oot'] }), [under]) && same(await ids('marmoset', { open: ['fw'] }), NOBODY), 'what\'s under it only with that game\'s spoilers showing');
const boss = await say(BO, 'weak to walrus', { thread: `card:${GANON}` }), tags = await say(BO, `So <#oot:card:${GANON}> then`);
is(same(await ids('walrus'), NOBODY) && same(await ids('walrus', { open: ['oot'] }), [boss]), 'talk about a spoiler entry the same');
is(same(await ids('ganon'), NOBODY) && same(await ids('ganon', { open: ['oot'] }), [tags]), 'and its name as a "#"');

// 4. Never shown --------------------------------------------------------------------------------------------------------------
await say(BO, 'platypus', { thread: `card:${GONE}` });
is(same(await ids('platypus'), NOBODY), 'an entry no longer in the app: its chat isn\'t found');
const bad = await say(BO, 'narwhal secret'), lost = await say(ANA, 'Lost post', { topic: 'help' });
await say(BO, 'narwhal reply', { thread: `post:${lost}` });
await db.exec(`update public.chat_messages set removed_at = now() where id in (${bad}, ${lost})`);
for (const [who, name] of [[null, 'a visitor'], [BO, 'its author'], [MOD, 'its moderator'], [VIL, 'staff']]) is(same(await ids('narwhal', {}, who), NOBODY), `removed messages, and replies under a removed post: not for ${name}`);
const made = await say(SEED, 'ocelot sighting', { topic: 'help' }), real = await say(BO, 'ocelot indeed', { thread: `post:${made}` });
for (const [who, name] of [[null, 'a visitor'], [ANA, 'a player'], [MOD, 'a game\'s moderator']]) is(same(await ids('ocelot', {}, who), NOBODY) && same(await ids('ocelot', { from: SEED }, who), NOBODY), `made-up messages, and replies under them: not for ${name}`);
is(same(await ids('ocelot', {}, VIL), [made, real]), 'staff find them');
await db.exec(`select public.seed_show(true)`);
is(same(await ids('ocelot'), [made, real]), 'and everyone, while they\'re shown to everyone');
await db.exec(`select public.seed_show(false)`);
is(same(await ids('ocelot'), NOBODY), 'and not after');
is((await readout()).every((v) => v === true), 'the readout still says true');
await as(VIL, `insert into public.staff_messages (author_id, body) values ('${VIL}', 'capybara plan')`);
await as(ANA, `select public.save_message(${other})`);
await as(BO, `select public.edit_message(${other}, 'Better words')`).catch(() => db.exec(`update public.chat_messages set body = 'Better words' where id = ${other}`));
is(same(await ids('capybara', {}, VIL), NOBODY) && same(await ids('nothing'), NOBODY), 'the Staff room, and a message\'s earlier words: never');
is(!Object.keys((await find('better'))[0]).some((k) => /save|removed|marked/.test(k)), 'and nothing says who saved or marked it');
await say(BO, 'axolotl', { game: 'wip' });
is(same(await ids('axolotl'), NOBODY) && (await ids('axolotl', { here: 'wip' })).length === 1, 'a game still being built: only from inside it');

// The closest matches follow every rule above: a word that's nowhere, beside one that is.
for (const [who, name] of [[null, 'a visitor'], [BO, 'a player'], [NEW, 'a newcomer'], [MOD, "a game's moderator"]]) {
  const got = [];
  for (const w of ['narwhal', 'ocelot', 'platypus', 'marmoset', 'walrus', 'ganon', 'axolotl', 'capybara']) got.push(...await near(`${w} zyzzyva`, {}, who));
  got.push(...await near('quetzal zyzzyva', { open: ['oot'] }, who));
  is(!got.length, `closest: nothing removed, made up, hidden, spoiling, gone, private or half built for ${name}`, got);
}
is(same(await near('marmoset zyzzyva', { open: ['oot'] }), [under]) && same(await near('ocelot zyzzyva', {}, VIL), [made, real]), 'and what may be found, is');

// 5. Who may do what ----------------------------------------------------------------------------------------------------------
const own = (await as(NEW, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
is(same(await ids('narwhal', { only: own }, NEW), NOBODY) && same(await ids('narwhal', {}, NEW), NOBODY) && same(await ids('ocelot', {}, NEW), NOBODY), 'a new game\'s starter finds no more than anyone');
for (const fn of [`chat_search_plain('x')`, `chat_search_words('x', false, false)`, `chat_search_things('x', false)`]) await refused(null, `select public.${fn}`, `a visitor can't call ${fn}`);
await refused(null, `insert into public.chat_messages (scope, author_id, body) values ('site', '${ANA}', 'x')`, 'nor write a message');
const inner = `select * from public.chat_search_find(to_tsquery('simple', 'narwhal'), null, null, '{}', false, false, null)`;
for (const [who, name] of [[null, 'a visitor'], [BO, 'a player'], [NEW, "a new game's starter"]]) {
  await refused(who, inner, `${name} can't call the inner search`);
  await refused(who, `select public.chat_search_terms('x y', true)`, 'nor its word splitter');
}
// Rerunning the limits file takes back visitors' grants, as it does for the vote counts: running this again gives them back.
await run(files.find((f) => f.includes('_limits')));
is((await readout())[1] === false, 'after rerunning the limits SQL the readout says visitors can\'t search');
await both();
is(same(await ids('passage'), [reply]) && same(await near('passage zyzzyva'), [reply]) && (await readout()).every((v) => v === true), 'and running this again puts it right');

// Like the live database on 2026-12-25: 20261125000000_profile_pictures.sql was never run, so profiles has no picture.
await db.exec(`alter table public.profiles drop column picture cascade`);
await both();
is((await readout()).every((v) => v === true) && (await find('passage'))[0]?.picture === null, 'it runs and finds without the profile pictures SQL too');

// 6. Speed: 20,000 messages ---------------------------------------------------------------------------------------------------
await db.exec(`set session_replication_role = replica;
  insert into public.chat_messages (scope, game_id, author_id, body)
  select 'game', 'oot', '${BO}', 'filler number ' || n || ' about ' || md5(n::text) || ' and the usual chatter of a busy evening' from generate_series(1, 20000) n;
  set session_replication_role = origin; analyze public.chat_messages;`);
const plan = (await q(`explain select id from public.chat_messages m where m.removed_at is null and m.kind = 'chat'
  and (public.chat_search_words(m.body, m.spoiler, m.topic_id is not null) @@ to_tsquery('simple', 'passage:*') or public.chat_search_things(m.body, m.spoiler) && array['x'])`)).map((x) => x['QUERY PLAN']).join('\n');
is(/chat_search_words_idx/.test(plan) && /chat_search_things_idx/.test(plan) && !/Seq Scan/.test(plan), 'the indexes are used', plan);
for (const words of ['usual zyzzyva', 'filler number zyzzyva quokka chatter busy evening usual', 'aa bb cc dd ee ff gg hh']) {
  const at = performance.now(), n = (await near(words, { here: 'oot' })).length, ms = Math.round(performance.now() - at);
  is(n <= 30 && ms < 3000, `closest to "${words}" among 20,000 messages: ${n} found in ${ms} ms`);
}
for (const words of ['passage', 'fi']) {
  const at = performance.now(), n = (await find(words, { here: 'oot' })).length, ms = Math.round(performance.now() - at);
  is(n > 0 && n <= 30, `"${words}" among 20,000 messages: ${n} found in ${ms} ms`);
}
