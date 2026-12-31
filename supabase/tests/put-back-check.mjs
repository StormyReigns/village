// Checks putting an entry back and undoing a sheet (20270123000000_put_back.sql) on an in-memory Postgres: who may, by the functions
// and by every direct write, each refusal, every kind of row a sheet can have, putting back again, who is told, and the caps.
// Usage: node supabase/tests/put-back-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270123000000_put_back.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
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
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1).rows?.[0]; } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, S, G, V, X, C] = [1, 2, 3, 4, 5, 6, 7].map(id);
const q = async (text) => (await db.query(text)).rows;
const one = async (text) => (await q(text))[0];
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  const r = await tx.query(text); return Object.assign(r.rows, { changed: r.affectedRows ?? 0 });
});
const refused = async (who, text, m, why) => { const r = await as(who, text).catch((e) => e.message); is(typeof r === 'string' && why.test(r), m, r); };
// By hand: an error, or nothing changed.
const nothing = async (who, text, m) => { const r = await as(who, text).catch((e) => e.message); is(typeof r === 'string' ? /permission denied|row-level security/.test(r) : !r.length && !r.changed, m, r); };
const s = (v) => `'${(typeof v === 'string' ? v : JSON.stringify(v)).replaceAll("'", "''")}'`;

// S starts the game, G is appointed there, V is an ArchMod, X has just started another game. A, B and C play.
await db.exec(`insert into auth.users (id) values ${[A, B, S, G, V, X, C].map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '90 days';
  insert into public.moderators (profile_id, game_id) values ('${V}', null);`);
const start = async (who, title, date) => (await as(who, `select public.start_game('${title}', '${title}', 'PC', '${date}', 'Roguelike', 'fantasy') as id`))[0].id;
const HADES = await start(S, 'Hades', '2020-09-17'); await start(X, 'Spire', '2030-02-01');
await as(V, `select public.launch_game('${HADES}')`); await as(V, `select public.appoint_moderator('${G}', '${HADES}')`);
await db.exec(`insert into public.app_pages (game_id, page_key, title, short, position) values ('${HADES}', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title) values ('${HADES}', 'units', 'people', 'characters', 'Units'), ('${HADES}', 'other', 'people', 'items', 'Other');`);

const body = (name, more = {}) => ({ name, sections: [], categories: {}, ...more });
const rev = async (card) => (await one(`select revision_id r from public.card_pointers where card_id = '${card}' and channel = 'stable'`))?.r ?? null;
const live = async (card) => (await one(`select r.content c from public.card_pointers p join public.card_revisions r on r.id = p.revision_id where p.card_id = '${card}' and p.channel = 'stable'`))?.c;
const send = async (who, content, card = null, base = null, block = 'units') => (await as(who, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, card_id, base_revision_id)
  values ('${HADES}', '${block}', 'fact', ${s('About ' + content.name)}, ${s(content)}, '${who}', ${card ? `'${card}'` : 'null'}, ${base ?? 'null'}) returning id`))[0].id;
const ship = async (d) => { await as(G, `select public.ship_draft('${d}')`); return (await one(`select card_id c from public.drafts where id = '${d}'`)).c; };
const add = async (who, content, block) => ship(await send(who, content, null, null, block));
const fix = async (who, card, more) => ship(await send(who, { ...await live(card), ...more }, card, await rev(card)));
const put = (card, to, seen, why = 'null') => `select public.revert_entry('${card}', ${to}, ${seen}, ${why}) as r`;
const undo = (b, why = `'Wrong column'`) => `select public.undo_batch('${b}', ${why}) as r`;
const sheet = async (who, title, rows) => (await as(who, `select public.send_batch('${HADES}', 'units', ${s(title)}, 'A spreadsheet', ${s(rows)}::jsonb) as id`))[0].id;
const total = async () => (await one('select count(*)::int n from public.card_revisions')).n;
const log = async () => one('select actor, action, target, subject, reason, ref from public.mod_log order by id desc limit 1');
const lines = async () => (await one('select count(*)::int n from public.mod_log')).n;
const note = async () => one(`select author_id, body, block_key, thread_key, event from public.chat_messages where kind = 'system' order by id desc limit 1`);
const news = (type) => q(`select profile_id, payload from public.inbox where type = '${type}' order by id`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('Running it');
const zag = await add(A, body('Zagreus', { description: 'Son of Hades' })), v1 = await rev(zag);
const state = async () => JSON.stringify([await q('select * from public.card_revisions order by id'), await q('select * from public.card_pointers order by card_id, channel'), await q('select * from public.pointer_events order by id')]);
const was = await state();
for (const when of ['running it', 'running it again']) { const r = await run(mine); is(r && Object.values(r).every((v) => v === true), `${when}: the readout says true on every line`, r); }
is(await state() === was, 'it changes no entry and no version');
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('Who may');
await fix(B, zag, { description: 'Son of Zeus' }); const v2 = await rev(zag);
const meg = await add(A, body('Megaera')), megRev = await rev(meg);
const who1 = await sheet(A, 'A sheet of names', [{ content: body('Thanatos'), card: null, revision: null }]);
await as(G, `select public.ship_batch('${who1}')`);
const than = (await one(`select card_id c from public.drafts where batch_id = '${who1}'`)).c;
for (const [who, name] of [[null, 'a visitor'], [C, 'a stranger'], [X, "another game's starter"], [A, 'the author']]) {
  const had = await state();
  await refused(who, put(zag, v1, v2), `${name} can't put an entry back`, /Only this game's moderators|permission denied/);
  await refused(who, undo(who1), '...nor undo a sheet', /Only this game's moderators|permission denied/);
  for (const t of [`update public.card_pointers set revision_id = ${v1} where card_id = '${zag}'`, `delete from public.card_pointers where card_id = '${zag}'`,
    `insert into public.card_pointers (card_id, channel, revision_id) values ('${zag}', 'preview', ${v1})`, `insert into public.card_revisions (card_id, content) values ('${zag}', '{}')`,
    `update public.card_revisions set content = '{}' where id = ${v1}`, `delete from public.card_revisions where id = ${v2}`, `delete from public.pointer_events where card_id = '${zag}'`,
    `delete from public.cards where id = '${zag}'`, `update public.draft_batches set undone_at = now() where id = '${who1}'`, `update public.draft_batches set undone_by = null where id = '${who1}'`,
    `delete from public.draft_batches where id = '${who1}'`, `insert into public.mod_log (action, game_id) values ('entry_put_back', '${HADES}')`, `delete from public.write_log`]) await nothing(who, t, `...by hand: ${t.slice(0, 62)}`);
  is(await state() === had, '...and everything is as it was');
}
// Nor do its own moderators write any of it by hand.
for (const t of [`update public.card_pointers set revision_id = ${v1} where card_id = '${zag}'`, `delete from public.card_revisions where id = ${v2}`, `update public.draft_batches set undone_at = now() where id = '${who1}'`]) await nothing(G, t, `a moderator by hand: ${t.slice(0, 50)}`);

console.log('One entry');
await refused(G, put(zag, megRev, v2), "another entry's version", /isn't a version of this entry/);
await refused(G, put(zag, 999999, v2), "a version that isn't there", /isn't a version of this entry/);
await refused(G, put(id(9), v1, v2), "an entry that isn't there", /Only this game's moderators/);
await refused(G, put(zag, v2, v2), 'the version in the app now', /version in the app now/);
for (const seen of [v1, 'null']) await refused(G, put(zag, v1, seen), `one that changed since they looked (${seen})`, /while you were looking/);
await refused(G, put(zag, v1, v2, `repeat('x', 301)`), 'a reason that is too long', /300 characters/);
const n0 = await total(), l0 = await lines(), waiting = await send(C, { ...await live(zag), stat: 'Sword' }, zag, v2), clash = await send(C, { ...await live(zag), description: 'Son of Zeus, really' }, zag, v2);
const v3 = (await as(G, put(zag, v1, v2, `'Hades is his father'`)))[0].r;
is(same(await live(zag), (await one(`select content c from public.card_revisions where id = ${v1}`)).c), 'the old version is in the app');
is(await total() === n0 + 1 && await rev(zag) === v3 && v3 > v2 && await one(`select 1 from public.card_revisions where id = ${v2}`), '...as a new version, with every other one kept');
const made = await one(`select summary, draft_id, created_by from public.card_revisions where id = ${v3}`);
is(made.summary === 'Put back: About Zagreus' && made.draft_id === null && made.created_by === G, '...by the moderator, with no Draft behind it', made);
is(await lines() === l0 + 1 && same(await log(), { actor: G, action: 'entry_put_back', target: B, subject: 'Zagreus', reason: 'Hades is his father', ref: zag }), '...one line in the log', await log());
let m = await note();
is(m.thread_key === `card:${zag}` && m.author_id === G && m.block_key === 'people' && m.body === 'Zagreus was put back to an earlier version.' && same([m.event.type, m.event.before, m.event.after, m.event.version, m.event.reason], ['put_back', v2, v3, v1, 'Hades is his father']), "...a note in the entry's chat", m);
let inbox = await news('entry_put_back');
is(inbox.length === 1 && inbox[0].profile_id === B && inbox[0].payload.title === 'Your change to Zagreus was taken out' && inbox[0].payload.body.includes('Hades is his father'), '...and one to whoever made the change, no one else', inbox);
const credit = async (who) => (await q(`select live from public.credit_drafts('${HADES}', '${who}') where card_id = '${zag}'`)).map((r) => r.live).join();
is(await credit(B) === 'false' && await credit(A) === 'true' && await credit(G) === '', "credit: the change stops counting, the author's counts, the moderator gets none", [await credit(A), await credit(B), await credit(G)]);
await as(G, `select public.ship_draft('${waiting}')`);
is((await live(zag)).stat === 'Sword' && (await live(zag)).description === 'Son of Hades', "a fix that was waiting still publishes, and doesn't bring the bad part back", await live(zag));
await refused(G, `select public.ship_draft('${clash}')`, '...and one for the part that was put back says so', /changed since this fix was written/);
const v4 = await rev(zag), v5 = (await as(S, put(zag, v2, v4)))[0].r;
is((await live(zag)).description === 'Son of Zeus' && !('stat' in await live(zag)), 'the change can be put back again, by the starter, with no reason');
inbox = await news('entry_put_back'); is(inbox.length === 2 && inbox[1].profile_id === C && inbox[1].payload.body === 'A moderator put it back to an earlier version. Your version is kept.', '...telling only whose change that took out', inbox.slice(1));
const v6 = (await as(V, put(zag, v3, v5)))[0].r;
is((await one(`select summary s from public.card_revisions where id = ${v6}`)).s === 'Put back: About Zagreus' && (await news('entry_put_back')).length === 2, 'an ArchMod puts it back once more: named once, and nobody is told twice');

console.log('A note that fails');
await db.exec(`create function public.no_notes() returns trigger language plpgsql as $$ begin raise exception 'no'; end $$;
  create trigger no_notes before insert on public.chat_messages for each row execute function public.no_notes(); create trigger no_notes before insert on public.inbox for each row execute function public.no_notes();`);
await as(G, put(zag, v2, v6)); is((await live(zag)).description === 'Son of Zeus', "a note or a piece of news that can't be written doesn't stop it");
await db.exec(`drop trigger no_notes on public.chat_messages; drop trigger no_notes on public.inbox;`);

console.log('Out of the app, and a deleted Block');
const rm = (await as(C, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, card_id, base_revision_id, action, source)
  values ('${HADES}', 'units', 'fact', 'Remove Megaera', ${s(body('Megaera'))}, '${C}', '${meg}', ${megRev}, 'remove', 'A copy') returning id`))[0].id;
await as(G, `select public.ship_draft('${rm}')`); is(await rev(meg) === null, 'an entry that was removed');
await refused(G, put(meg, megRev, megRev), '...needs to be seen as removed', /while you were looking/);
await as(G, put(meg, megRev, 'null')); is((await live(meg)).name === 'Megaera' && (await note()).body === 'Megaera is back in the app.', '...comes back');
const orb = await add(A, body('Orb'), 'other'), o1 = await rev(orb); await fix(B, orb, { stat: 'Red' }); const o2 = await rev(orb);
await db.exec(`insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action) values ('${HADES}', 'other', 'fact', 'Delete Other', '{}', '${A}', 'stable', 'remove_block'); update public.game_blocks set page_key = null where block_key = 'other'`);
await refused(G, put(orb, o1, o2), "an entry whose Block was deleted can't be put back", /Block this belongs to was deleted/);

console.log('A sheet');
const NAMES = ['Same', 'Later', 'Touched', 'Righted', 'Removed']; const cards = {};
for (const n of NAMES) cards[n] = await add(A, body(n, { stat: 'Old', description: 'First' }));
const row = async (n) => ({ content: { ...await live(cards[n]), stat: 'Wrong' }, card: cards[n], revision: await rev(cards[n]) });
const aside = await add(A, body('Aside', { stat: 'Old' })), asideRow = { content: body('Aside', { stat: 'Wrong' }), card: aside, revision: await rev(aside) };
await fix(B, aside, { stat: 'Newer' });
const rows = [...await Promise.all(NAMES.map(row)), asideRow, ...['Added', 'Improved', 'Gone'].map((n) => ({ content: body(n, { stat: 'Wrong' }), card: null, revision: null }))];
const b = await sheet(B, 'A wrong column', rows);
await refused(G, undo(b), "a sheet that isn't published", /isn't in the app/);
const shipped = (await as(G, `select public.ship_batch('${b}') as r`))[0].r; is(shipped.shipped === 8 && shipped.aside === 1, 'published: eight rows, one set aside', shipped);
for (const n of ['Added', 'Improved', 'Gone']) cards[n] = (await one(`select card_id c from public.drafts where batch_id = '${b}' and content ->> 'name' = '${n}'`)).c;
await fix(C, cards.Later, { description: 'Second' }); await fix(C, cards.Touched, { stat: 'Right' }); await fix(C, cards.Righted, { stat: 'Old' }); await fix(C, cards.Improved, { description: 'Better' });
for (const n of ['Removed', 'Gone']) await db.exec(`delete from public.card_pointers where card_id = '${cards[n]}'`);
const onAdded = await send(C, { ...await live(cards.Added), description: 'Waiting' }, cards.Added, await rev(cards.Added));
for (const why of ['null', `'  '`, `'no'`, `repeat('x', 301)`]) await refused(G, undo(b, why), `it needs a reason: ${why}`, /3 to 300/);
await refused(G, undo(id(9)), "a sheet that isn't there", /Only this game's moderators/);
const n1 = await total(), l1 = await lines(), msgs = async () => (await one(`select count(*)::int n from public.chat_messages where event ->> 'type' in ('put_back', 'batch_undone')`)).n, m1 = await msgs(), mark = await rev(cards.Added);
const r = (await as(G, undo(b)))[0].r;
is(r.back === 2 && r.out === 1 && r.left === 2 && r.already === 3 && same(r.names.toSorted(), ['Improved', 'Touched']), 'it says how many of each, and names those left', r);
is((await live(cards.Same)).stat === 'Old' && (await live(cards.Same)).description === 'First', 'fixed, unchanged since: the version before');
is((await live(cards.Later)).stat === 'Old' && (await live(cards.Later)).description === 'Second', "fixed, changed since: only the sheet's part comes off", await live(cards.Later));
is((await live(cards.Touched)).stat === 'Right', 'fixed, and the same part changed since: left as it is');
is((await live(cards.Righted)).stat === 'Old', 'put right by hand already: left alone');
is(await rev(cards.Added) === null, 'added, unchanged since: out of the app');
is((await live(cards.Improved)).description === 'Better' && (await live(cards.Improved)).stat === 'Wrong', 'added, changed since: left as it is');
is(await rev(cards.Removed) === null && await rev(cards.Gone) === null, 'removed since: still out');
is((await live(aside)).stat === 'Newer', "a row set aside when it was published isn't touched");
is(await total() === n1 + 2, 'two versions more, and none fewer');
const waited = await one(`select status, decline_reason d from public.drafts where id = '${onAdded}'`); is(waited.status === 'declined' && waited.d === 'The entry was removed from the app.', 'a fix waiting on an entry that left is told so', waited);
const done = await one(`select status, undone_at is not null at, undone_by by from public.draft_batches where id = '${b}'`); is(done.status === 'stable' && done.at && done.by === G, 'the sheet is marked', done);
const undone = await q(`select target, subject, reason, ref from public.mod_log where action = 'batch_undone'`);
is(await lines() === l1 + 2 && undone.length === 1 && same(undone[0], { target: B, subject: 'A wrong column', reason: 'Wrong column', ref: b }), "one line in the log for the sheet (and the waiting fix's own)", [await lines() - l1, undone]);
m = await one(`select thread_key, event from public.chat_messages where event ->> 'type' = 'batch_undone'`);
is(await msgs() === m1 + 1 && m.thread_key === 'block:units' && m.event.back === 2 && m.event.out === 1 && m.event.left === 2 && m.event.reason === 'Wrong column', "one note in the Block's chat, none in the entries'", m);
inbox = await news('batch_undone'); is(inbox.length === 1 && inbox[0].profile_id === B && inbox[0].payload.title === 'A wrong column was taken back out of the app', 'and one piece of news, to its sender', inbox);
await refused(G, undo(b), 'only once', /already undone/);

console.log('Put back again');
await as(G, put(cards.Added, mark, 'null')); is((await live(cards.Added)).name === 'Added', 'an entry it took out comes back');
const sameWrong = (await one(`select max(r.id) i from public.card_revisions r join public.drafts d on d.id = r.draft_id where r.card_id = '${cards.Same}' and d.batch_id = '${b}'`)).i;
await as(G, put(cards.Same, sameWrong, await rev(cards.Same))); is((await live(cards.Same)).stat === 'Wrong', "and so does the sheet's change to one");

console.log('The missing event, and your own work');
const own = await sheet(G, 'My own sheet', [{ content: { ...await live(cards.Same), stat: 'Mine' }, card: cards.Same, revision: await rev(cards.Same) }]); await as(G, `select public.ship_batch('${own}')`);
await db.exec(`delete from public.pointer_events where to_revision = ${await rev(cards.Same)}`);
const own1 = (await as(G, undo(own)))[0].r; is(own1.back === 1 && own1.out === 0 && (await live(cards.Same)).stat === 'Wrong', 'an entry with an older version is never taken out, even if its move was never written down', own1);
is((await news('batch_undone')).length === 1, "undoing your own sheet isn't news to you");

console.log('The caps');
await db.exec('delete from public.write_log');
await db.exec(`insert into public.write_log (who, kind) select '${G}', 'put_back' from generate_series(1, 59)`);
const seen = await rev(cards.Later), older = (await one(`select min(id) i from public.card_revisions where card_id = '${cards.Later}'`)).i;
await as(G, put(cards.Later, older, seen)); is(true, 'the 60th entry in an hour');
await refused(G, put(cards.Later, seen, await rev(cards.Later)), '...but not the 61st', /60 entries put back an hour/);
await as(S, put(cards.Later, seen, await rev(cards.Later))); is(true, '...while another moderator still can');
await db.exec(`insert into public.write_log (who, kind) select '${G}', 'undo_batch' from generate_series(1, 9)`);
await as(G, undo(who1)); is(await rev(than) === null, 'the 10th sheet in an hour');
const last = await sheet(A, 'One more sheet', [{ content: body('Nyx'), card: null, revision: null }]); await as(G, `select public.ship_batch('${last}')`);
await refused(G, undo(last), '...but not the 11th', /10 sheets undone an hour/);
await db.exec(`update public.write_log set at = now() - interval '61 minutes'`); is((await as(G, undo(last)))[0].r.out === 1, 'an hour later there is room again');
