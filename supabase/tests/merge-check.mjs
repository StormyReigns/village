// Checks that publishing a fix merges it (20261219000000_merge_fixes.sql) on an in-memory Postgres
// with the same Supabase-like stubs as schema-check.mjs: two fixes to different parts both land in
// either order, a clash is refused and a moderator can publish it anyway for the clashing parts
// only, a fix on the Stable version publishes as written, removals and new entries still publish,
// and a batch row whose entry changed since merges instead of being set aside.
// (Setups, new Pages and Blocks and game settings: setup-check, structure-check, game-settings-check.)
// Usage: node supabase/tests/merge-check.mjs supabase/migrations
/* eslint-disable @typescript-eslint/no-unused-expressions, @typescript-eslint/no-unused-vars */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };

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
for (const f of files) {
  try { await db.exec(readFileSync(join(process.argv[2], f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const merge = files.find((f) => f.includes('merge_fixes'));
await db.exec(readFileSync(join(process.argv[2], merge), 'utf8'));
ok('migrations applied, and the merge SQL runs twice');

const MOD = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', C = '55555555-5555-5555-5555-555555555555';
await db.exec(`
  insert into auth.users (id, raw_user_meta_data) values ('${MOD}', '{"full_name":"Matt"}'), ('${B}', '{"full_name":"Mira"}'), ('${C}', '{}');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', null);
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values ('fw', 'units-and-classes', 'Units and classes', 'Units', 'Users', 'berry', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'units', 'Units', 'units-and-classes', 'characters');
`);

const asUser = async (uid, sql) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const one = async (uid, sql) => (await asUser(uid, sql)).rows[0];
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const fails = async (uid, sql, label, word) => {
  try { await asUser(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { !word || e.message.includes(word) ? ok(`${label} ("${e.message}")`) : bad(`${label}: wrong reason "${e.message}"`); }
};

// An entry in the app, and its Stable version's id and content.
const CAI = { name: 'Cai', description: 'A knight.', stats: { hp: 20, str: 6 }, sections: [{ label: 'Recruit', text: 'Chapter 2' }], categories: { Group: 'Fiery Mane' } };
let n = 0;
const entry = async (content = CAI) => {
  const id = `33333333-3333-3333-3333-${String(++n).padStart(12, '0')}`;
  await db.exec(`insert into public.cards (id, game_id, block_key, slug) values ('${id}', 'fw', 'units', 'cai-${n}');
    insert into public.card_revisions (card_id, content, summary) values ('${id}', ${q(content)}, 'first');
    insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions where card_id = '${id}';`);
  return id;
};
const live = async (card) => (await db.query(`select p.revision_id as rev, r.content from public.card_pointers p join public.card_revisions r on r.id = p.revision_id where p.card_id = '${card}' and p.channel = 'stable'`)).rows[0];
// A fix written from the entry's Stable version now: `change` is applied on top of it.
const fix = async (card, change, author = B) => {
  const { rev, content } = await live(card);
  return (await one(author, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, author_id)
    values ('fw', 'units', '${card}', ${rev}, 'fact', 'Fix Cai', ${q({ ...content, ...change(content) })}, '${author}') returning id`)).id;
};
const ship = (id, force = false) => asUser(MOD, force ? `select public.ship_draft('${id}', true)` : `select public.ship_draft('${id}')`);

// Two fixes to different parts land, in either order ----------------------------------------------
for (const order of ['stats first', 'description first']) {
  const card = await entry();
  const stats = await fix(card, (c) => ({ stats: { ...c.stats, hp: 24 } }));
  const words = await fix(card, () => ({ description: 'A knight of the Fiery Mane.' }));
  const [first, second] = order === 'stats first' ? [stats, words] : [words, stats];
  await ship(first);
  try { await ship(second); } catch (e) { bad(`${order}: the second fix was refused: ${e.message}`); }
  const { content } = await live(card);
  content.stats.hp === 24 && content.stats.str === 6 && content.description === 'A knight of the Fiery Mane.' && content.sections[0]?.text === 'Chapter 2'
    ? ok(`two fixes to different parts both land (${order})`) : bad(`${order}: ${JSON.stringify(content)}`);
}

// Two sections, matched by label, merge too; and a fix that adds a section keeps the other one's.
{
  const card = await entry();
  const recruit = await fix(card, () => ({ sections: [{ label: 'Recruit', text: 'Chapter 3, talk with Mira' }] }));
  const tips = await fix(card, (c) => ({ sections: [...c.sections, { label: 'Tips', text: 'Keep him out of magic range' }] }));
  await ship(recruit); await ship(tips);
  const { content } = await live(card);
  content.sections.map((x) => `${x.label}: ${x.text}`).join(' | ') === 'Recruit: Chapter 3, talk with Mira | Tips: Keep him out of magic range'
    ? ok('sections merge by label: one fix rewrites a section, another adds one') : bad('sections ' + JSON.stringify(content.sections));
}

// A clash: the same stat, two different values ---------------------------------------------------
{
  const card = await entry();
  const a = await fix(card, (c) => ({ stats: { ...c.stats, hp: 24 }, description: 'A knight of the Fiery Mane.' }));
  const b = await fix(card, (c) => ({ stats: { ...c.stats, hp: 26 }, name: 'Cai the Bold' }), C);
  await ship(a);
  await fails(MOD, `select public.ship_draft('${b}')`, 'a second fix to the same stat is refused, naming it', 'Stats changed since this fix was written');
  const still = await db.query(`select status from public.drafts where id = '${b}'`);
  still.rows[0].status === 'open' ? ok('the refused fix stays open for a decision') : bad('status ' + still.rows[0].status);
  await fails(B, `select public.ship_draft('${b}', true)`, 'only moderators publish anyway', 'moderators');
  await ship(b, true);
  const { content } = await live(card);
  content.stats.hp === 26 && content.name === 'Cai the Bold' && content.description === 'A knight of the Fiery Mane.' && content.stats.str === 6
    ? ok('publishing anyway: its stat wins, and the first fix\'s description stays') : bad('force ' + JSON.stringify(content));
}

// Several clashing parts are all named; the same change made twice isn't a clash.
{
  const card = await entry();
  const a = await fix(card, (c) => ({ stats: { ...c.stats, hp: 24 }, name: 'Sir Cai', description: 'Knight.' }));
  const b = await fix(card, (c) => ({ stats: { ...c.stats, hp: 25 }, name: 'Cai the Bold', description: 'Knight.' }));
  await ship(a);
  await fails(MOD, `select public.ship_draft('${b}')`, 'every clashing part is named once', 'Name and Stats changed');
  const card2 = await entry();
  const same1 = await fix(card2, (c) => ({ stats: { ...c.stats, hp: 24 } }));
  const same2 = await fix(card2, (c) => ({ stats: { ...c.stats, hp: 24 }, description: 'Knight.' }));
  await ship(same1);
  try { await ship(same2); ok('two fixes making the same change don\'t clash'); } catch (e) { bad('same change clashed: ' + e.message); }
}

// Lists are one part: two fixes changing the routes clash, even if they could be joined.
{
  const card = await entry({ ...CAI, routes: ['theodora'] });
  const a = await fix(card, () => ({ routes: ['theodora', 'ardin'] }));
  const b = await fix(card, () => ({ routes: ['theodora', 'yahna'] }));
  await ship(a);
  await fails(MOD, `select public.ship_draft('${b}')`, 'a list (routes) is one part: two changes to it clash', 'Appears on');
}

// A fix on the Stable version publishes exactly as written ----------------------------------------
{
  const card = await entry();
  const written = { ...CAI, description: 'Rewritten.', sections: [{ label: 'Recruit', text: 'Chapter 2' }, { label: 'Tips', text: '' }] };
  const { rev } = await live(card);
  const d = (await one(B, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, author_id)
    values ('fw', 'units', '${card}', ${rev}, 'fact', 'Fix', ${q(written)}, '${B}') returning id`)).id;
  await ship(d);
  const { content } = await live(card);
  JSON.stringify(content) === JSON.stringify((await db.query(`select ${q(written)} as c`)).rows[0].c)
    ? ok('a fix written on the Stable version is published as written') : bad('as written ' + JSON.stringify(content));
}

// A fix taking a part away (a picture) merges as a removal of that part.
{
  const card = await entry({ ...CAI, icon: 'cai.png' });
  const a = await fix(card, () => ({ description: 'A knight.' + ' Loyal.' }));
  const { rev, content: c0 } = await live(card);
  const { icon: _drop, ...noIcon } = c0;
  const b = (await one(B, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, author_id)
    values ('fw', 'units', '${card}', ${rev}, 'fact', 'No picture', ${q(noIcon)}, '${B}') returning id`)).id;
  await ship(a); await ship(b);
  const { content } = await live(card);
  !('icon' in content) && content.description === 'A knight. Loyal.' ? ok('a fix that takes a picture away merges too') : bad('removal of a part ' + JSON.stringify(content));
}

// New entries and removals publish as before ------------------------------------------------------
{
  const fresh = (await one(B, `insert into public.drafts (game_id, block_key, kind, title, content, author_id)
    values ('fw', 'units', 'fact', 'Goliath', ${q({ name: 'Goliath', sections: [], categories: {} })}, '${B}') returning id`)).id;
  await ship(fresh);
  const made = await db.query(`select r.content->>'name' as name from public.drafts d join public.card_pointers p on p.card_id = d.card_id and p.channel = 'stable' join public.card_revisions r on r.id = p.revision_id where d.id = '${fresh}'`);
  made.rows[0]?.name === 'Goliath' ? ok('a new entry still publishes') : bad('new entry ' + JSON.stringify(made.rows));

  const card = await entry();
  const stale = await fix(card, () => ({ description: 'Old fix' }));
  await ship(await fix(card, (c) => ({ stats: { ...c.stats, hp: 30 } })));
  const { rev } = await live(card);
  const removal = (await one(B, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, action, title, content, source, author_id)
    values ('fw', 'units', '${card}', ${rev}, 'fact', 'remove', 'Remove Cai', '{}', 'Not in this game', '${B}') returning id`)).id;
  await ship(removal);
  const gone = await db.query(`select (select count(*)::int from public.card_pointers where card_id = '${card}') as pointers, (select status from public.drafts where id = '${stale}') as stale`);
  gone.rows[0].pointers === 0 && gone.rows[0].stale === 'declined' ? ok('a removal still takes the entry out, and declines fixes waiting on it') : bad('removal ' + JSON.stringify(gone.rows));
}

// Batches: a row whose entry changed since now merges; only a clash sets it aside -----------------
{
  const calm = await entry(), clash = await entry();
  const calmRev = (await live(calm)).rev, clashRev = (await live(clash)).rev;
  const rows = [
    { content: { ...CAI, name: 'Cai', stats: { hp: 20, str: 7 } }, card: calm, revision: calmRev },
    { content: { ...CAI, name: 'Cai', stats: { hp: 21, str: 6 } }, card: clash, revision: clashRev },
  ];
  const batch = (await one(B, `select public.send_batch('fw', 'units', 'Mira''s stat sheet', 'Fan stat sheet by Mira', ${q(rows)}) as id`)).id;
  await ship(await fix(calm, () => ({ description: 'Someone else fixed the words' })));
  await ship(await fix(clash, (c) => ({ stats: { ...c.stats, hp: 22 } })));
  const res = (await one(MOD, `select public.ship_batch('${batch}') as r`)).r;
  const calmNow = (await live(calm)).content, clashNow = (await live(clash)).content;
  res.shipped === 1 && res.aside === 1 && calmNow.stats.str === 7 && calmNow.description === 'Someone else fixed the words'
    ? ok('a batch row whose entry changed since, on other parts, ships and keeps the newer fix') : bad('batch calm ' + JSON.stringify({ res, calmNow }));
  const aside = await db.query(`select batch_id, status from public.drafts where card_id = '${clash}' and title = 'Cai'`);
  clashNow.stats.hp === 22 && aside.rows[0]?.batch_id === null && aside.rows[0]?.status === 'open'
    ? ok('a batch row that clashes is set aside as its own Draft') : bad('batch clash ' + JSON.stringify({ clashNow, rows: aside.rows }));
}
