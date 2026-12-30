// Checks deleting a Block as a Draft, bringing it back, and Sheets as a Block of its own (20270114000000_delete_blocks.sql) on an in-memory
// Postgres holding the starter app: who can, what's refused, that nothing in the Block is lost, and that no direct write gets around it.
// Usage: node supabase/tests/delete-blocks-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], read = (f) => readFileSync(f, 'utf8');
const ok = (m) => console.log('  ok   ' + m), bad = (m) => { console.log('  FAIL ' + m); process.exitCode = 1; };
const is = (yes, m, more) => (yes ? ok(m) : bad(`${m} ${JSON.stringify(more)}`));
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const mine = '20270114000000_delete_blocks.sql', seed = read('supabase/seed-app.sql');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (f === mine) { await db.exec(read('supabase/seed.sql')); await db.exec(seed.replace(/d\.action = 'remove_block'/g, 'false')); await db.exec(`delete from public.game_blocks where plan_setup ->> 'sheets' = 'true'`); }
  try { await db.exec(read(join(dir, f))); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); }
}
const rows = async (sql) => (await db.query(sql)).rows, one = async (sql) => (await rows(sql))[0];
const FW = 'fortunes-weave', sheetsThere = () => rows(`select block_key, page_key, type, plan_setup, icon from public.game_blocks where game_id = '${FW}' and plan_setup ->> 'sheets' = 'true'`);
{ const s = await sheetsThere(); is(s.length === 1 && s[0].page_key === 'party' && s[0].icon === 'Table2', 'a game with a party Planner gets Sheets beside it', s); }
await db.exec(read(join(dir, mine)));
is((await sheetsThere()).length === 1, 'running the file twice adds it once');

const B = '22222222-2222-2222-2222-222222222222', C = '33333333-3333-3333-3333-333333333333', MOD = '77777777-7777-7777-7777-777777777777', OTHER = '88888888-8888-8888-8888-888888888888';
await db.exec(`
  insert into auth.users (id, raw_user_meta_data) values ('${B}', '{"full_name":"Mira"}'), ('${C}', '{"full_name":"Cam"}'), ('${MOD}', '{}'), ('${OTHER}', '{}');
  insert into public.games (id, title, status, preset) values ('other', 'Another game', 'draft', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${MOD}', '${FW}'), ('${OTHER}', 'other');
  insert into public.game_blocks (game_id, block_key, title, page_key, type, plan_setup, position) values ('${FW}', 'planner', 'Planner', 'party', 'planner', '{"roster":"units"}', 50);
`);
const as = async (uid, sql) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const no = async (uid, sql, label, word) => { try { await as(uid, sql); bad(label + ' (it went through)'); } catch (e) { word.test(e.message) ? ok(label) : bad(`${label}: wrong reason "${e.message}"`); } };
const ask = async (key, extra = '{}', who = B) => (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, source, author_id, action)
  values ('${FW}', '${key}', 'opinion', 'Delete ${key}', '{"name":"x"}'::jsonb || '${extra}'::jsonb, 'Added twice', '${who}', 'remove_block') returning id`)).rows[0].id;
const ship = (id, who = MOD) => as(who, `select public.ship_draft('${id}')`), back = (id, who = MOD) => as(who, `select public.restore_block('${id}')`);
const block = (key) => one(`select page_key, position from public.game_blocks where game_id = '${FW}' and block_key = '${key}'`);

// The accidental second Planner --------------------------------------------------------------------------------------------
const plan = await ask('planner', '{"was":{"page":"units"}}');
is((await block('planner')).page_key === 'party', 'a suggestion changes nothing by itself');
await no(null, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action) values ('${FW}', 'planner', 'opinion', 'x', '{}', '${B}', 'remove_block')`, 'signed out, no one can suggest it', /row-level security|permission denied/);
await no(B, `select public.ship_draft('${plan}')`, 'its author can’t publish it', /moderators/);
await no(OTHER, `select public.ship_draft('${plan}')`, 'nor can another game’s moderator', /moderators/);
await no(MOD, `update public.drafts set status = 'stable' where id = '${plan}'`, 'nor a moderator, around the button', /Publish/);
for (const f of ['ship_block_removal(d)', 'ship_structure(d)']) await no(MOD, `select public.${f} from public.drafts d where d.id = '${plan}'`, `${f} can’t be called directly`, /permission denied/);
await no(MOD, `select public.sheets_block('${FW}')`, 'nor sheets_block', /permission denied/);
for (const who of [null, B, OTHER]) {
  let n = 0; try { n = (await as(who, `update public.game_blocks set page_key = null where game_id = '${FW}' returning 1`)).rows.length; } catch { /* refused outright */ }
  let m = 0; try { m = (await as(who, `delete from public.game_blocks where game_id = '${FW}' returning 1`)).rows.length; } catch { /* refused outright */ }
  is(n + m === 0, `${who ? (who === B ? 'a player' : 'a new game’s starter') : 'signed out'}: no Block can be taken out directly`, [n, m]);
}
await no(MOD, `delete from public.game_blocks where game_id = '${FW}' and block_key = 'planner'`, 'even a moderator can’t erase one', /permission denied/);
await ship(plan);
is((await block('planner'))?.page_key === null, 'a moderator publishes it: the Block leaves its Page, and is kept', await block('planner'));
{ const d = await one(`select status, decided_by, content from public.drafts where id = '${plan}'`); is(d.status === 'stable' && d.decided_by === MOD && d.content.was.page === 'party' && d.content.name === 'Planner', 'where it was is the database’s word, not the sender’s', d); }
{ const n = await one(`select body, block_key, event from public.chat_messages where linked_draft_id = '${plan}'`); is(/was removed from the app/.test(n?.body) && n.block_key === 'party' && n.event.removed === true, 'the chat says so', n); }
{ const n = await one(`select payload from public.inbox where profile_id = '${B}' and payload ->> 'draft' = '${plan}'`); is(n?.payload.removed === true, 'and its author hears', n); }
is(!(await rows(`select 1 from public.chat_messages where event ->> 'type' = 'line' and body ~ 'Planner'`)).length, 'no "new in the app" line for it');
await no(MOD, `select public.ship_draft('${plan}')`, 'it’s published once', /already been decided/);

// Bringing it back ----------------------------------------------------------------------------------------------------------
for (const [who, name] of [[B, 'its author'], [OTHER, 'another game’s moderator']]) await no(who, `select public.restore_block('${plan}')`, `${name} can’t bring it back`, /moderators can/);
await no(null, `select public.restore_block('${plan}')`, 'nor anyone signed out', /permission denied/);
await back(plan);
is((await block('planner')).page_key === 'party' && (await block('planner')).position === 50, 'a moderator does: same Page, same place');
await no(MOD, `select public.restore_block('${plan}')`, 'only once', /already back/);

// One that's full, with things waiting on it ----------------------------------------------------------------------------------
await no(MOD, `select public.ship_draft('${await ask('units')}')`, 'a Block a Tier list or Planner uses stays', /uses this Block/);
const count = () => one(`select (select count(*)::int from public.cards where game_id = '${FW}' and block_key = 'how-to') as cards, (select count(*)::int from public.card_revisions r join public.cards c on c.id = r.card_id where c.game_id = '${FW}' and c.block_key = 'how-to') as versions`);
const had = await count();
const fix = async (title) => (await as(C, `insert into public.drafts (game_id, block_key, kind, title, content, author_id) values ('${FW}', 'how-to', 'fact', '${title}', '{"name":"${title}","sections":[],"categories":{}}', '${C}') returning id`)).rows[0].id;
const waiting = await fix('Waiting'), idea = (await as(C, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action) values ('${FW}', 'how-to', 'opinion', 'How to on Units', '{"name":"How to"}', '${C}', 'add_block') returning id`)).rows[0].id;
const batch = (await as(C, `select public.send_batch('${FW}', 'how-to', 'Three guides', 'My notes', '[{"content":{"name":"One","sections":[],"categories":{}}}]') as id`)).rows[0].id;
const guides = await ask('how-to'), twin = await ask('how-to', '{}', C);
await ship(guides);
const now = await one(`select (select status from public.drafts where id = '${waiting}') as fix, (select decline_reason from public.drafts where id = '${waiting}') as why, (select status from public.drafts where id = '${idea}') as idea,
  (select status from public.draft_batches where id = '${batch}') as batch, (select status from public.drafts where batch_id = '${batch}') as row, (select status from public.drafts where id = '${twin}') as twin`);
is(now.fix === 'declined' && /deleted/.test(now.why) && now.batch === 'declined' && now.row === 'declined' && now.twin === 'declined', 'updates waiting on it are declined, saying why', now);
is(now.idea === 'open', 'a suggested new Block that only shares its key is left alone', now);
is(had.cards > 0 && JSON.stringify(await count()) === JSON.stringify(had), `its ${had.cards} entries and every version are kept`, await count());
await no(MOD, `select public.ship_draft('${await fix('Late')}')`, 'an update sent too late says the Block was deleted', /was deleted/);
await ship(idea).then(() => bad('a Block with no name was added'), () => ok('(that idea was never a real one)'));
await db.exec(seed);
is((await block('how-to'))?.page_key === null && (await count()).cards === had.cards, 'rerunning the starter content doesn’t put it back, or erase it', await block('how-to'));
await back(guides);
is((await block('how-to')).page_key === 'guides', 'and it comes back, full');

// Sheets, once a game -----------------------------------------------------------------------------------------------------------
await db.exec(`insert into public.player_sheets (id, game_id, profile_id, block_key, title, sheet) select gen_random_uuid(), '${FW}', '${B}', 'units', 'Mine', '{"rows":[]}'`);
const gone = await ask((await sheetsThere())[0].block_key);
const addSheets = async () => (await as(B, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, action) values ('${FW}', 'your-sheets', 'opinion', 'Sheets', '{"name":"Sheets","pageKey":"party","block":{"title":"Sheets","type":"planner","icon":"Table2","sheets":true}}', '${B}', 'add_block') returning id`)).rows[0].id;
const again = await addSheets();
await no(MOD, `select public.ship_draft('${again}')`, 'a second Sheets Block is refused', /sheets already, in Your sheets/);
await ship(gone);
is((await one(`select count(*)::int as n from public.player_sheets where profile_id = '${B}'`)).n === 1, 'deleting Sheets keeps players’ sheets');
await ship(again);
is((await sheetsThere()).filter((s) => s.page_key).length === 1 && (await one(`select block_key from public.drafts where id = '${again}'`)).block_key === 'your-sheets-2', 'then a new one can be added, with a key of its own', await sheetsThere());
await no(MOD, `select public.restore_block('${gone}')`, 'and the old one can’t come back beside it', /sheets already, in Sheets/);
