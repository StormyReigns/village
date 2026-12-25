// Checks builder credit (20261219300000_builder_credit.sql) on an in-memory Postgres with the same
// Supabase-like stubs as schema-check.mjs: who added an entry and whose fixes still show, a fix that a
// later fix fully replaced no longer counts (one partly replaced still does), removed entries and
// starter content credit no one as adder, yes votes count only from other people, answers count when
// they became an entry, moderators are marked, and visitors can read the counts but not the inner list.
// Usage: node supabase/tests/credit-check.mjs supabase/migrations
/* eslint-disable @typescript-eslint/no-unused-expressions */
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
  const text = readFileSync(join(process.argv[2], f), 'utf8');
  // Twice, in its own place: a later file (Build 39) gives builder_credit one more column.
  try { await db.exec(text); if (f.includes('builder_credit')) await db.exec(text); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
ok('migrations applied, and the credit SQL runs twice');

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const MOD = id(1), ANA = id(2), BEN = id(3), CAI = id(4), DEV = id(5);
await db.exec(`
  insert into auth.users (id, raw_user_meta_data) values ('${MOD}', '{"full_name":"Matt"}'), ('${ANA}', '{"full_name":"Ana"}'),
    ('${BEN}', '{"full_name":"Ben"}'), ('${CAI}', '{"full_name":"Cai"}'), ('${DEV}', '{"full_name":"Dev"}');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', null), ('${DEV}', 'fw');
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'live', 'tactics-rpg');
  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values
    ('fw', 'units-and-classes', 'Units and classes', 'Units', 'Users', 'berry', '', 0), ('oot', 'items', 'Items', 'Items', 'Sword', 'sun', '', 0);
  insert into public.game_blocks (game_id, block_key, title, page_key, type) values ('fw', 'units', 'Units', 'units-and-classes', 'characters'), ('oot', 'items', 'Items', 'items', 'items');
`);

const asUser = async (uid, sql) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const one = async (uid, sql) => (await asUser(uid, sql)).rows[0];
const q = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const live = async (card) => (await db.query(`select p.revision_id as rev, r.content from public.card_pointers p join public.card_revisions r on r.id = p.revision_id where p.card_id = '${card}' and p.channel = 'stable'`)).rows[0];
const ship = (d) => asUser(MOD, `select public.ship_draft('${d}')`);
const block = { fw: 'units', oot: 'items' };

// A new entry by `author`, published; returns its card.
const add = async (author, content, game = 'fw') => {
  const d = (await one(author, `insert into public.drafts (game_id, block_key, kind, title, content, author_id)
    values ('${game}', '${block[game]}', 'fact', ${q(content.name)}::text, ${q(content)}, '${author}') returning id`)).id;
  await ship(d);
  return { card: (await db.query(`select card_id from public.drafts where id = '${d}'`)).rows[0].card_id, draft: d };
};
// A fix by `author` written on the live version, published.
const fix = async (author, card, change, game = 'fw') => {
  const { rev, content } = await live(card);
  const d = (await one(author, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, author_id)
    values ('${game}', '${block[game]}', '${card}', ${rev}, 'fact', 'Fix', ${q({ ...content, ...change(content) })}, '${author}') returning id`)).id;
  await ship(d);
  return d;
};
const entryCredit = async (card) => (await db.query(`select added_by, fixed_by from public.entry_credit('fw') where card_id = '${card}'`)).rows[0];
const credit = async (who, game = 'fw') => (await db.query(`select * from public.builder_credit('${game}', '${who}')`)).rows[0];

const KNIGHT = { name: 'Cai', description: 'A knight.', stats: { hp: 20, str: 6 }, sections: [{ label: 'Recruit', text: 'Chapter 2' }], categories: {} };

// An entry shows who added it and whose fixes still show -----------------------------------------
const { card: knight, draft: knightDraft } = await add(ANA, KNIGHT);
await fix(BEN, knight, () => ({ description: 'A knight of the Fiery Mane.' }));
await fix(CAI, knight, (c) => ({ stats: { ...c.stats, hp: 24 } }));
await fix(ANA, knight, () => ({ sections: [{ label: 'Recruit', text: 'Chapter 3' }] }));
{
  const e = await entryCredit(knight);
  e?.added_by === ANA ? ok('the entry was added by its first Draft\'s author') : bad('added_by ' + JSON.stringify(e));
  JSON.stringify(e?.fixed_by) === JSON.stringify([CAI, BEN]) ? ok('fixed by the others, latest first, without the one who added it') : bad('fixed_by ' + JSON.stringify(e?.fixed_by));
}

// A fix fully replaced by a later one doesn't count; one only partly replaced still does ----------
const { card: sword } = await add(ANA, { name: 'Sword', description: 'Sharp.', stats: { atk: 5, wt: 3 }, sections: [], categories: {} });
await fix(BEN, sword, () => ({ description: 'Very sharp.' }));                         // fully replaced below
await fix(CAI, sword, (c) => ({ stats: { ...c.stats, atk: 6, wt: 4 } }));              // only atk replaced below
await fix(DEV, sword, (c) => ({ description: 'The sharpest.', stats: { ...c.stats, atk: 7 } }));
{
  const e = await entryCredit(sword);
  !e.fixed_by.includes(BEN) ? ok('a fix whose every change a later fix replaced isn\'t live') : bad('Ben still credited ' + JSON.stringify(e.fixed_by));
  e.fixed_by.includes(CAI) ? ok('a fix with one change still showing (weight) is live') : bad('Cai lost credit ' + JSON.stringify(e.fixed_by));
  JSON.stringify(e.fixed_by) === JSON.stringify([DEV, CAI]) ? ok('Sword: fixed by Dev, then Cai') : bad('sword ' + JSON.stringify(e.fixed_by));
}

// Putting a value back as it was: the replaced fix shows again ---------------------------------------
{
  const { card } = await add(CAI, { name: 'Bow', description: 'Long.', sections: [], categories: {} });
  await fix(ANA, card, () => ({ description: 'Short.' }));
  await fix(BEN, card, () => ({ description: 'Medium.' }));
  await fix(DEV, card, () => ({ description: 'Short.' }));
  const e = await entryCredit(card);
  e.fixed_by.includes(ANA) && !e.fixed_by.includes(BEN) ? ok('whoever\'s words are live now gets the credit (Ana\'s "Short." came back)') : bad('bow ' + JSON.stringify(e.fixed_by));
}

// Starter content credits no adder; a removed entry credits no one -------------------------------
{
  const card = id(6);
  await db.exec(`insert into public.cards (id, game_id, block_key, slug) values ('${card}', 'fw', 'units', 'starter');
    insert into public.card_revisions (card_id, content, summary) values ('${card}', ${q(KNIGHT)}, 'starter');
    insert into public.card_pointers (card_id, channel, revision_id) select card_id, 'stable', id from public.card_revisions where card_id = '${card}';`);
  await fix(BEN, card, () => ({ description: 'Fixed starter.' }));
  const e = await entryCredit(card);
  e?.added_by === null && JSON.stringify(e?.fixed_by) === JSON.stringify([BEN]) ? ok('starter entry: no adder, the fixer is credited') : bad('starter ' + JSON.stringify(e));

  const { card: gone } = await add(BEN, { name: 'Gone', description: 'x', sections: [], categories: {} });
  await fix(CAI, gone, () => ({ description: 'y' }));
  const { rev } = await live(gone);
  const rm = (await one(ANA, `insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, action, title, content, source, author_id)
    values ('fw', 'units', '${gone}', ${rev}, 'fact', 'remove', 'Remove Gone', '{}', 'Not in this game', '${ANA}') returning id`)).id;
  await ship(rm);
  !(await entryCredit(gone)) ? ok('a removed entry credits no one (and the removal isn\'t credit)') : bad('removed ' + JSON.stringify(await entryCredit(gone)));
}

// Counts per builder ---------------------------------------------------------------------------
{
  const ana = await credit(ANA), ben = await credit(BEN), cai = await credit(CAI);
  ana.entries === 2 && ana.fixes === 2 ? ok('Ana: 2 entries live, 2 fixes live (her own fix to her own entry counts as a fix)') : bad('ana ' + JSON.stringify(ana));
  ben.entries === 0 && ben.fixes === 2 ? ok('Ben: the removed entry and the replaced fixes don\'t count; 2 fixes live') : bad('ben ' + JSON.stringify(ben));
  cai.entries === 1 && cai.fixes === 2 ? ok('Cai: 1 entry, 2 fixes live (his fix on the removed entry is gone)') : bad('cai ' + JSON.stringify(cai));
  ana.week === 4 ? ok('live changes in the last 7 days are counted') : bad('week ' + ana.week);
}

// Votes: only other people's yes votes count -----------------------------------------------------
await db.exec(`
  insert into public.draft_votes (draft_id, voter_id, value) values
    ('${knightDraft}', '${ANA}', 1),   -- her own: never counts (the vote rule refuses it too)
    ('${knightDraft}', '${BEN}', 1),
    ('${knightDraft}', '${CAI}', 1),
    ('${knightDraft}', '${DEV}', -1);  -- "Looks wrong" isn't credit
`);
(await credit(ANA)).confirmed === 2 ? ok('confirmed by others: 2 yes votes, not her own and not the "Looks wrong"') : bad('confirmed ' + (await credit(ANA)).confirmed);

// Answers that became entries -------------------------------------------------------------------
{
  const { draft } = await add(BEN, { name: 'Lance', description: 'Long reach.', sections: [], categories: {} });
  const { draft: own } = await add(BEN, { name: 'Axe', description: 'Heavy.', sections: [], categories: {} });
  const open = (await one(BEN, `insert into public.drafts (game_id, block_key, kind, title, content, author_id)
    values ('fw', 'units', 'fact', 'Mace', ${q({ name: 'Mace', sections: [], categories: {} })}, '${BEN}') returning id`)).id;
  await db.exec(`insert into public.questions (game_id, body, asked_by, status, answer_draft_id, answered_by) values
    ('fw', 'Where is the lance?', '${CAI}', 'answered', '${draft}', '${BEN}'),
    ('fw', 'Where is the axe?', '${BEN}', 'answered', '${own}', '${BEN}'),
    ('fw', 'Where is the mace?', '${ANA}', 'answered', '${open}', '${BEN}');`);
  (await credit(BEN)).answers === 1 ? ok('answers that became entries: 1 (not his own question, not one still waiting)') : bad('answers ' + (await credit(BEN)).answers);
}

// Moderators are marked, per game; other games are counted apart ----------------------------------
{
  const { card } = await add(DEV, { name: 'Ocarina', sections: [], categories: {} }, 'oot');
  await fix(ANA, card, () => ({ description: 'A flute.' }), 'oot');
  const dev = await credit(DEV), devOot = await credit(DEV, 'oot');
  dev.moderator === true && devOot.moderator === false ? ok('a moderator of one game is marked there only') : bad('mod ' + JSON.stringify([dev, devOot]));
  const all = (await db.query(`select game_id, entries, fixes from public.builder_credit(null, '${ANA}') order by game_id`)).rows;
  JSON.stringify(all) === JSON.stringify([{ game_id: 'fw', entries: 2, fixes: 2 }, { game_id: 'oot', entries: 0, fixes: 1 }])
    ? ok('every game at once, one row per game') : bad('all games ' + JSON.stringify(all));
  const everyone = (await db.query(`select count(*)::int as n from public.builder_credit('fw', null)`)).rows[0].n;
  everyone === 4 ? ok('everyone with credit in a game: 4 (Matt published but built nothing)') : bad('everyone ' + everyone);
}

// Visitors can read the counts, not the inner list ----------------------------------------------
{
  await db.exec(`set role anon;`);
  try {
    const r = await db.query(`select count(*)::int as n from public.entry_credit('fw')`);
    r.rows[0].n > 0 ? ok('a visitor can read entry credit') : bad('anon entry credit empty');
    const b = await db.query(`select count(*)::int as n from public.builder_credit('fw')`);
    b.rows[0].n === 4 ? ok('a visitor can read builder credit') : bad('anon builder credit ' + b.rows[0].n);
    try { await db.query(`select * from public.credit_drafts('fw')`); bad('a visitor could read credit_drafts'); }
    catch { ok('credit_drafts is internal'); }
  } finally { await db.exec(`reset role;`); }
}
