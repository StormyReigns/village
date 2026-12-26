// Checks renaming a game's Pages (20261231950000_page_names.sql) on an in-memory Postgres with the same Supabase-like
// stubs as powers-check.mjs: moderators rename, anyone else suggests, the address never changes, and nobody writes
// to a Page by hand (tried as a visitor, a player, and a new game's starter).
// Usage: node supabase/tests/page-names-check.mjs supabase/migrations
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
// Again, with Windows line endings, as it may be pasted.
const mine = readFileSync(join(process.argv[2], files.find((f) => f.includes('page_names'))), 'utf8');
const readout = (await db.exec(mine.replace(/\r?\n/g, '\r\n'))).at(-1).rows[0];
Object.values(readout).every((v) => v === true) ? ok('it runs twice, and its readout is all true') : bad('readout ' + JSON.stringify(readout));

const S = '22222222-2222-2222-2222-222222222222', P = '44444444-4444-4444-4444-444444444444', X = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users (id) values ('${S}'), ('${P}'), ('${X}');`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const works = async (uid, sql, label) => { try { await as(uid, sql); ok(label); } catch (e) { bad(`${label}: ${e.message}`); } };
const q = (v) => (v === null ? 'null' : `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`);

const start = async (who, title, short) => (await as(who, `select public.start_game('${title}', '${short}', 'PC', '2027-02-01'::date, 'Puzzle', 'cozy') as id`)).rows[0].id;
const gid = await start(S, 'Hollow Spire', 'Spire');
const other = await start(X, 'Other Tower', 'Tower');
await db.exec(`delete from public.app_pages where game_id in ('${gid}', '${other}');
  insert into public.app_pages (game_id, page_key, title, short, position) values
    ('${gid}', 'units', 'Units', 'Units', 0), ('${gid}', 'world', 'World', 'World', 1), ('${other}', 'units', 'Units', 'Units', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('${gid}', 'heroes', 'units', 'characters', 'Heroes', 0);`);

const all = async () => (await db.query(`select game_id, page_key, title, short, position from public.app_pages where game_id in ('${gid}', '${other}') order by 1, 2`)).rows;
const page = async (key) => (await db.query(`select page_key as key, title, short from public.app_pages where game_id = '${gid}' and page_key = '${key}'`)).rows[0];
const names = async (...keys) => { const out = []; for (const k of keys) out.push(await page(k)); return out; };
const rename = (pages, before, game = gid) => `select public.rename_pages('${game}', ${q(pages)}, ${q(before)})`;
/** Refused for the reason given, and no Page changed. */
const refused = async (uid, sql, label, word) => {
  const was = JSON.stringify(await all());
  try { await as(uid, sql); bad(label + ' (it went through)'); }
  catch (e) { word.test(e.message) ? ok(label + ' (refused)') : bad(`${label}: wrong reason "${e.message}"`); }
  if (JSON.stringify(await all()) !== was) bad(label + ': a Page changed');
};
const is = async (key, title, short, label) => { const r = await page(key); r?.title === title && r.short === short ? ok(label) : bad(label + ' ' + JSON.stringify(r)); };

// A moderator renames ------------------------------------------------------------------------------------------
const first = await names('units');
await works(S, rename([{ key: 'units', title: '  Heroes   and foes ', short: 'Heroes' }], first), "the game's moderator renames a Page");
await is('units', 'Heroes and foes', 'Heroes', 'the new name is in, tidied, at the same address');
(await db.query(`select page_key from public.game_blocks where game_id = '${gid}' and block_key = 'heroes'`)).rows[0].page_key === 'units'
  ? ok('its Blocks are still on it') : bad('a Block moved');
await works(S, rename(first, await names('units')), 'renaming it back works');
await is('units', 'Units', 'Units', 'and it reads as before');
await works(S, rename([{ key: 'units', title: 'Party members', short: '' }], await names('units')), 'a rename with no word for the bottom bar');
await is('units', 'Party members', 'Party', "uses the name's first word");
const both = await names('units', 'world');
await works(S, rename([{ key: 'units', title: 'World', short: 'World' }, { key: 'world', title: 'Party members', short: 'Party' }], both), 'two Pages swap names');
await is('units', 'World', 'World', 'and each keeps its address');
await works(S, rename(both, await names('units', 'world')), 'and swap back');

// What's typed is checked ----------------------------------------------------------------------------------------
const now = await names('units');
const typed = (title, short = 'Ok') => rename([{ key: 'units', title, short }], now);
await refused(S, typed('   '), 'an empty name', /needs a name/);
await refused(S, typed('\u200b\u202e'), 'a name that would look empty', /needs a name/);
await refused(S, typed('x'.repeat(41)), 'a name over 40 characters', /needs a name/);
await refused(S, typed('Fine', 'x'.repeat(25)), 'a bottom bar word over 24 characters', /24 characters/);
await refused(S, typed('wORLD'), "another Page's name, whatever its capitals", /already called/);
await refused(S, rename([{ key: 'nope', title: 'Nope', short: 'Nope' }], now), "a Page that isn't there", /isn't in the app/);
await refused(S, rename([{ key: 'units', title: 'A', short: 'A' }, { key: 'units', title: 'B', short: 'B' }], now), 'the same Page twice', /once at a time/);
await refused(S, rename([], now), 'an empty list', /no Page names/);
await refused(S, rename({ key: 'units' }, now), 'something that is not a list', /no Page names/);
await refused(S, rename(null, now), 'nothing at all', /no Page names/);
await refused(S, rename([{ key: 'units', title: 'New', short: 'New' }], first), 'a Page renamed since the settings were opened', /renamed since/);
await refused(S, rename([{ key: 'units', title: 'New', short: 'New' }], null), 'a rename that does not say what the Page was called', /renamed since/);

// Who may, and never by hand ---------------------------------------------------------------------------------------
const deface = rename([{ key: 'units', title: 'Defaced', short: 'Defaced' }], now);
await refused(null, deface, 'a signed-out visitor renaming', /permission denied/);
await refused(P, deface, 'a player renaming without votes', /moderators/);
await refused(X, deface, "another game's starter renaming", /moderators/);
for (const [who, name] of [[null, 'a visitor'], [P, 'a player'], [S, "the game's own starter"]]) {
  await refused(who, `update public.app_pages set title = 'Defaced' where game_id = '${gid}' and page_key = 'units'`, `${name} writing a name by hand`, /permission denied/);
  await refused(who, `update public.app_pages set page_key = 'moved' where game_id = '${gid}' and page_key = 'world'`, `${name} changing an address by hand`, /permission denied/);
}
await works(S, `insert into public.app_pages (game_id, page_key, title, short, position) values ('${gid}', 'spare', 'Spare', 'Spare', 2)`, 'a moderator still adds a Page');
await works(S, `delete from public.app_pages where game_id = '${gid}' and page_key = 'spare'`, 'and takes back an empty one');

// Suggested as a Draft ----------------------------------------------------------------------------------------------
const send = async (game, before) => (await as(P, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action)
  values ('${gid}', '@game', 'opinion', 'New settings', ${q({ name: 'New settings', sections: [], categories: {}, game, before })}, '${P}', 'game') returning id`)).rows[0].id;
const status = async (id) => (await db.query(`select status from public.drafts where id = '${id}'`)).rows[0].status;
const genre = async () => (await db.query(`select genre from public.games where id = '${gid}'`)).rows[0].genre;
const waiting = await names('units');
const a = await send({ pages: [{ key: 'units', title: 'Knights', short: 'Knights' }], genre: 'Action' }, { pages: waiting, genre: 'Puzzle' });
const b = await send({ pages: [{ key: 'units', title: 'Squires', short: 'Squires' }] }, { pages: waiting });
const c = await send({ pages: [{ key: 'world', title: 'Places', short: 'Places' }] }, { pages: await names('world') });
await is('units', 'Party members', 'Party', 'a suggested rename changes nothing while it waits');
await refused(P, `select public.ship_draft('${a}')`, 'its author publishing it', /moderators/);
await works(S, `select public.ship_draft('${a}')`, 'the moderator publishes it, with another setting in the same Draft');
await is('units', 'Knights', 'Knights', 'the Page has its new name');
(await genre()) === 'Action' && (await status(a)) === 'stable' ? ok('the other setting is in, and the Draft is published') : bad('draft a');
await refused(S, `select public.ship_draft('${b}')`, 'a second rename of that Page, sent before the first went in', /renamed since/);
(await status(b)) !== 'stable' ? ok('and it still waits') : bad('draft b');
await works(S, `select public.ship_draft('${c}')`, 'a rename of another Page is not held up by it');
const mixed = await send({ genre: 'Racing', pages: [{ key: 'units', title: '', short: '' }] }, { genre: 'Action', pages: await names('units') });
await refused(S, `select public.ship_draft('${mixed}')`, 'a Draft with one bad name', /needs a name/);
(await genre()) === 'Action' ? ok('and none of its other settings go in') : bad('half published');

// The limit ----------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.write_log (who, kind) select '${S}', 'page_name' from generate_series(1, 60)`);
await refused(S, rename([{ key: 'units', title: 'Again', short: 'Again' }], await names('units')), 'more than 60 renames in an hour', /lot of renaming/);
