// Checks a game's symbol set and Fortune's Weave's item fill (20261215000000_item_symbols.sql) on an in-memory Postgres
// with the same Supabase-like stubs as game-settings-check.mjs: the set is checked on every write (a moderator's direct
// save and a published Draft), a Draft can't overwrite a set changed since, the setup gains its fields once, and the
// fill changes only entries nobody edited, once.
// Usage: node supabase/tests/symbols-check.mjs supabase/migrations supabase/seed-app.sql
/* eslint-disable @typescript-eslint/no-unused-expressions, @typescript-eslint/no-unused-vars */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite();
const files = readdirSync(process.argv[2]).filter((f) => f.endsWith('.sql')).sort();
const mine = readFileSync(join(process.argv[2], files.find((f) => f.includes('item_symbols'))), 'utf8');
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
await db.exec(readFileSync(process.argv[3], 'utf8'));
await db.exec(mine);
ok('migrations and the starter app applied, and the symbols SQL runs again after them');

const B = '22222222-2222-2222-2222-222222222222', FWMOD = '77777777-7777-7777-7777-777777777777';
await db.exec(`
  insert into auth.users (id) values ('${B}'), ('${FWMOD}');
  insert into public.moderators (profile_id, game_id) values ('${FWMOD}', 'fortunes-weave');
`);
const as = async (uid, sql) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const fails = async (uid, sql, label, word) => {
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { !word || e.message.includes(word) ? ok(label + ' (refused)') : bad(`${label}: wrong reason "${e.message}"`); }
};
const q = (s) => `'${JSON.stringify(s).replace(/'/g, "''")}'`;
const symbols = async () => (await db.query(`select symbols from public.games where id = 'fortunes-weave'`)).rows[0].symbols;

// 1. The set ------------------------------------------------------------------------------------------------------
const set = await symbols();
set?.length === 18 && set[0].id === 'fire' && set[0].glyph === 'Flame' && set[0].color === 'berry'
  ? ok(`Fortune's Weave has its set (${set.length}, Fire first)`) : bad('set ' + JSON.stringify(set));

const good = [...set, { id: 'water', name: 'Water', glyph: 'Waves', color: 'sky' }];
await as(FWMOD, `update public.games set symbols = ${q(good)}::jsonb where id = 'fortunes-weave'`);
(await symbols()).length === 19 ? ok('a moderator saves a set directly') : bad('direct save');
for (const [label, s] of [
  ['an id with capitals', [{ id: 'Fire', name: 'Fire', glyph: 'Flame', color: 'berry' }]],
  ['a glyph not in the library', [{ id: 'fire', name: 'Fire', glyph: 'Rocket', color: 'berry' }]],
  ['a color that isn\'t a Page hue', [{ id: 'fire', name: 'Fire', glyph: 'Flame', color: '#ff0000' }]],
  ['a blank name', [{ id: 'fire', name: '  ', glyph: 'Flame', color: 'berry' }]],
  ['one id twice', [{ id: 'fire', name: 'Fire', glyph: 'Flame', color: 'berry' }, { id: 'fire', name: 'Blaze', glyph: 'Flame', color: 'sun' }]],
  ['61 symbols', Array.from({ length: 61 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, glyph: 'Flame', color: 'berry' }))],
]) await fails(FWMOD, `update public.games set symbols = ${q(s)}::jsonb where id = 'fortunes-weave'`, `a direct save with ${label}`, 'games_symbols_ok');
await as(B, `update public.games set symbols = '[]'::jsonb where id = 'fortunes-weave'`);
(await symbols()).length === 19 ? ok('a non-moderator\'s direct save changes nothing') : bad('a non-moderator changed the set');

// 2. A Draft --------------------------------------------------------------------------------------------------------
const send = async (game, before, who = B) => (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action)
  values ('fortunes-weave', '@game', 'opinion', 'New settings', ${q({ name: 'New settings', sections: [], categories: {}, game, before })}::jsonb, '${who}', 'game') returning id`)).rows[0].id;
const status = async (id) => (await db.query(`select status from public.drafts where id = '${id}'`)).rows[0].status;
const cur = await symbols();
const renamed = cur.map((s) => (s.id === 'fire' ? { ...s, name: 'Flame' } : s));
const d1 = await send({ symbols: renamed }, { symbols: cur });
await as(FWMOD, `select public.ship_draft('${d1}')`);
(await status(d1)) === 'stable' && (await symbols()).find((s) => s.id === 'fire').name === 'Flame'
  ? ok('a Builder\'s symbol set Draft, published, renames Fire to Flame') : bad('draft publish');
const d2 = await send({ symbols: [{ id: 'x', name: 'X', glyph: 'Rocket', color: 'berry' }] }, { symbols: await symbols() });
await fails(FWMOD, `select public.ship_draft('${d2}')`, 'a Draft with a glyph not in the library', 'symbol from the library');
const d3 = await send({ symbols: [] }, { symbols: cur }); // sent before the rename was published
await fails(FWMOD, `select public.ship_draft('${d3}')`, 'a Draft made before the set changed', 'changed since');
const d4 = await send({ title: "Fire Emblem: Fortune's Weave" }, { title: "Fire Emblem: Fortune's Weave" });
await as(FWMOD, `select public.ship_draft('${d4}')`);
(await status(d4)) === 'stable' && (await symbols()).length === 19 ? ok('other settings Drafts still publish and leave the set alone') : bad('other settings');

// 3. The setup ------------------------------------------------------------------------------------------------------
const block = async (k) => (await db.query(`select fields, stats from public.game_blocks where game_id = 'fortunes-weave' and block_key = '${k}'`)).rows[0];
// Put the two Blocks back as they were before the redesign, then run the SQL twice.
const w0 = await block('weapons-and-magic');
const oldFields = w0.fields.filter((f) => f.key !== 'Symbols').map((f) => {
  if (f.key === 'Where to get it') { const { sources, ...rest } = f; return rest; }
  if (f.key === 'Who can use it') return { key: 'Who can use it', label: 'Who can use it', kind: 'text', off: true };
  return f;
});
const oldStats = w0.stats.filter((s) => s.key !== 'uses').map(({ headline, ...s }) => s);
const i0 = await block('items');
const oldItems = i0.fields.filter((f) => f.key !== 'Symbols').map((f) => { if (f.key === 'Where to get it') { const { sources, ...rest } = f; return rest; } return f; });
await db.exec(`update public.game_blocks set fields = ${q(oldFields)}::jsonb, stats = ${q(oldStats)}::jsonb where game_id = 'fortunes-weave' and block_key = 'weapons-and-magic';
  update public.game_blocks set fields = ${q(oldItems)}::jsonb where game_id = 'fortunes-weave' and block_key = 'items';`);

// 4. The fill: put the starter entries back as they were before it, edit one by hand, and hold a Draft on another.
const fill = JSON.parse(/jsonb_array_elements\(\$fill\$(.*?)\$fill\$::jsonb\) x;/s.exec(mine)[1]);
for (const r of fill) {
  await db.exec(`update public.card_revisions v set content = jsonb_set(v.content, '{sections}', ${q(r.old)}::jsonb) #- '{stats,uses}'
    from public.cards c join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
    where v.id = p.revision_id and c.game_id = 'fortunes-weave' and c.block_key = '${r.block}' and c.slug = '${r.slug}'`);
}
const revs = async () => (await db.query(`select count(*)::int as n from public.card_revisions`)).rows[0].n;
const entry = async (block, slug) => (await db.query(`select v.content from public.cards c join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
  join public.card_revisions v on v.id = p.revision_id where c.game_id = 'fortunes-weave' and c.block_key = '${block}' and c.slug = '${slug}'`)).rows[0]?.content;
// Someone fixed Bronze Sword's sources by hand: it must be left alone.
await db.exec(`update public.card_revisions v set content = jsonb_set(v.content, '{sections}', '[{"label":"Where to get it","text":"Sold at Dagsion Armorer (fixed)"}]'::jsonb)
  from public.cards c join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
  where v.id = p.revision_id and c.game_id = 'fortunes-weave' and c.block_key = 'weapons-and-magic' and c.slug = 'bronze-sword'`);
const before = await revs();
await db.exec(mine);
const after = await revs();
await db.exec(mine);
const again = await revs();

const w1 = await block('weapons-and-magic');
const keys = w1.fields.map((f) => f.key);
keys.indexOf('Symbols') === keys.indexOf('Weapon type') + 1 ? ok('Weapons and magic: Symbols sits right after Weapon type') : bad('symbols field ' + keys.join(', '));
keys.filter((k) => k === 'Symbols').length === 1 ? ok('and only once after running twice') : bad('symbols twice');
const who = w1.fields.find((f) => f.key === 'Who can use it');
who?.kind === 'links' && who.to === 'units' && !who.off ? ok('"Who can use it" links to Units and is switched on') : bad('who ' + JSON.stringify(who));
w1.fields.find((f) => f.key === 'Where to get it')?.sources?.[0]?.name === 'Shop' ? ok('"Where to get it" has its kinds of source') : bad('sources');
w1.stats.filter((s) => s.headline).map((s) => s.key).join() === 'might,hit,weight' && w1.stats.filter((s) => s.key === 'uses').length === 1
  ? ok('Might, Hit and Weight are the headline numbers, and Uses is added once') : bad('stats ' + JSON.stringify(w1.stats));
const i1 = await block('items');
i1.fields.map((f) => f.key).indexOf('Symbols') === i1.fields.map((f) => f.key).indexOf('Type') + 1 && !i1.fields.some((f) => f.to === 'units')
  ? ok('Items: Symbols after Type, and no Who link added there') : bad('items fields');

after - before === fill.length - 1 ? ok(`the fill adds one revision per untouched entry (${after - before} of ${fill.length}; the hand-edited one is left)`) : bad(`fill revisions ${after - before} of ${fill.length}`);
again === after ? ok('running it again adds nothing') : bad(`second run added ${again - after}`);
const wind = await entry('weapons-and-magic', 'wind');
const sec = (c, l) => c?.sections?.find((s) => s.label === l)?.text;
sec(wind, 'Symbols')?.split('\n').includes('vs-flying') && /\bSirocco\b/.test(sec(wind, 'Who can use it') ?? '') && wind.stats?.uses === 10
  ? ok('Wind: symbols, who can use it and 10 uses') : bad('wind ' + JSON.stringify(wind));
sec(await entry('weapons-and-magic', 'bronze-sword'), 'Where to get it') === 'Sold at Dagsion Armorer (fixed)' ? ok('a hand-edited entry is left alone') : bad('bronze sword was changed');
const hist = (await db.query(`select count(*)::int as n from public.card_revisions v join public.cards c on c.id = v.card_id where c.slug = 'wind' and c.block_key = 'weapons-and-magic'`)).rows[0].n;
hist >= 2 ? ok('the old text stays in history') : bad('history ' + hist);
