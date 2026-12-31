// Checks 20270127000000_votes_that_count.sql (Build 81a; docs/staff.md, "Levels"): which published changes count, from history and as they
// happen; votes with and without force; launching a game and blurring a picture by votes and concerns that count; the trusted level given and
// taken by hand; and the same things tried straight at the tables as a visitor, a stranger and a new game's starter.
// Usage: node supabase/tests/votes-that-count-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.endsWith('_votes_that_count.sql'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// F the Founder (Admin); V an ArchMod; M a chosen moderator of fw, X was one; S started zed. A, B and C have changes in fw. W1 to W5 joined a
// week ago and have none. N joined today, with a Discord account from long ago. P is a plain villager. H had one before X stopped.
const id = (n) => [8, 4, 4, 4, 12].map((k) => n.repeat(k)).join('-');
const P1 = Object.fromEntries('F V M X S A B C N P H'.split(' ').map((k, i) => [k, id('123456789ab'[i])]));
const { F, V, M, X, S, A, B, C, N, P, H } = P1, W = [1, 2, 3, 4, 5].map((n) => `cccccccc-cccc-cccc-cccc-cccccccccc0${n}`), SEED = '5eed0000-0000-4000-8000-000000000001';
await db.exec(`
  insert into auth.users (id) values ${[...Object.values(P1), ...W, SEED].map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '1 year' where id <> '${N}';
  update public.profiles set created_at = now() - interval '7 days' where id in (${W.map((w) => `'${w}'`)});
  update public.profiles set is_founder = true where id = '${F}';
  insert into auth.identities values ('${N}', 'discord', '${(BigInt(Date.now() - 900 * 864e5) - 1420070400000n) << 22n}');
  insert into public.games (id, title, short_title, status, preset, created_by) values ('fw', 'Fortune''s Weave', 'Weave', 'live', 'tactics-rpg', null),
    ('oot', 'Ocarina of Time', 'Ocarina', 'live', 'tactics-rpg', null), ('zed', 'Zed Quest', 'Zed', 'draft', 'custom', '${S}'), ('yon', 'Yonder', 'Yonder', 'draft', 'custom', '${P}');
  insert into public.moderators (profile_id, game_id, created_at, appointed_at) values ('${V}', null, now() - interval '90 days', null), ('${M}', 'fw', now() - interval '90 days', now() - interval '60 days'),
    ('${S}', 'zed', now() - interval '90 days', null);
  insert into public.mod_log (at, actor, action, game_id, target) values (now() - interval '50 days', '${F}', 'mod_added', 'fw', '${X}'), (now() - interval '20 days', '${F}', 'mod_removed', 'fw', '${X}');
  insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('fw', 'units', 'Units', 'Units', 'Users', 1), ('zed', 'units', 'Units', 'Units', 'Users', 1);
  insert into public.game_blocks (game_id, block_key, page_key, title, type, icon) values ('fw', 'units', 'units', 'Units', 'characters', 'Users'), ('zed', 'units', 'units', 'Units', 'characters', 'Users');
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claims', '${who ? JSON.stringify({ sub: who }) : ''}', true);`);
  return (await tx.query(text)).rows;
});
const refused = async (who, text, m, why = /permission denied|row-level security/) => { try { await as(who, text); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } };
const works = async (who, text, m) => { try { const r = await as(who, text); is(true, m); return r; } catch (e) { is(false, m, e.message); return []; } };
let n = 0;
/** A change in an app since before, by someone, let in by someone, days ago. */
const past = async (author, by, days, game = 'fw', batch = null) => (await q(`insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, decided_by, decided_at, created_at, batch_id)
  values ('${game}', 'units', 'fact', 'Old ${++n}', '{"name":"Old ${n}"}', '${author}', 'stable', ${by ? `'${by}'` : 'null'}, now() - interval '${days} days', now() - interval '99 days', ${batch ? `'${batch}'` : 'null'}) returning id`))[0].id;
/** Sends an update as its author, and gives its id. */
const send = async (author, game = 'fw') => (await as(author, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status)
  values ('${game}', 'units', 'fact', 'New ${++n}', '{"name":"New ${n}"}', '${author}', 'open') returning id`))[0].id;
const vote = (who, draft, value = 1) => as(who, `insert into public.draft_votes (draft_id, voter_id, value) values ('${draft}', '${who}', ${value})`);
const scores = async (draft) => (await as(null, `select ups::int u, downs::int d, counted_ups::int cu, counted_downs::int cd, standout::float s, counted_standout::float cs from public.draft_scores where draft_id = '${draft}'`))[0];
const counted = async (who) => (await q(`select count(*)::int c from public.counted_changes where author_id = '${who}'`))[0].c;
const level = async (who, g) => (await q(`select public.level_of('${who}', ${g ? `'${g}'` : 'null'}) l`))[0].l;
const isNew = async (who) => (await q(`select public.is_new_account('${who}') x`))[0].x;
const status = async (g) => (await q(`select status from public.games where id = '${g}'`))[0].status;

// History ------------------------------------------------------------------------------------------------------------------------
const sheet = async (undone) => (await q(`insert into public.draft_batches (source, game_id, block_key, title, author_id, status, undone_at) values ('My notes', 'fw', 'units', 'Sheet', '${P}', 'stable', ${undone ? 'now()' : 'null'}) returning id`))[0].id;
const good = [await past(A, F, 30), await past(A, V, 30), await past(B, M, 30), await past(H, X, 30)];
await past(P, M, 70);                    // M wasn't a moderator yet
await past(P, X, 10);                    // X had stopped
await past(M, M, 30); await past(F, F, 30); // their own
await past(S, S, 30, 'zed'); await past(P, S, 30, 'zed'); // a starter's approvals
await past(P, null, 30);                 // nobody's name on it
await past(P, F, 30, 'fw', await sheet(true));
await past(SEED, F, 30);
const old = await send(C);
for (const w of W.slice(0, 3)) await vote(w, old);
await vote(A, old); await vote(B, old, -1);
const before = JSON.stringify(await as(null, `select draft_id, game_id, block_key, ups, downs, viewers, standout from public.draft_scores order by 1`));
const logs = async () => (await q(`select (select count(*) from public.mod_log)::int a, (select count(*) from public.inbox)::int b, (select count(*) from public.chat_messages)::int c`))[0];
const quiet = JSON.stringify(await logs());

await run(mine);
const r = (await run(mine)).rows[0];
console.log('Its readout: ' + JSON.stringify(r));
is(Object.values(r).filter((v) => typeof v === 'boolean').length === 8 && Object.values(r).every((v) => v !== false), 'it runs twice, and the first eight say true');
is(JSON.stringify(await logs()) === quiet && await status('zed') === 'draft' && await status('yon') === 'draft', 'running it logs, sends and launches nothing');

console.log('From history');
const rows = async () => (await q(`select draft_id d from public.counted_changes`)).map((x) => x.d).sort().join();
is(await rows() === [...good].sort().join(), 'exactly the four let in by a chosen moderator, an ArchMod or the Admin at the time', await rows());
is(Number(r.changes_that_count) === 4 && Number(r.changes_in_apps) === 13 && Number(r.votes_that_count) === 2, 'the readout counts the same', r);
is([r.admins, r.archmods, r.mods, r.trusted, r.with_a_change_that_counts, r.villagers, r.new_here].map(Number).join() === '1,1,1,0,3,9,1', 'everyone is at one level', r);
is(JSON.stringify(await as(null, `select draft_id, game_id, block_key, ups, downs, viewers, standout from public.draft_scores order by 1`)) === before, 'the old totals read as before, signed out');
let s = await scores(old);
is(s.u === 4 && s.d === 1 && s.cu === 1 && s.cd === 1, 'beside them, the two votes that count', s);
await db.exec(`delete from public.counted_changes; insert into public.counted_changes values ('${old}', '${C}', 'fw', '${F}', now())`);
await q(`select public.rebuild_counted_changes()`);
is(await rows() === [...good].sort().join(), 'made again from history, it’s the same list, and a wrong row goes');

console.log('Levels');
for (const [who, g, want] of [[F, null, 'admin'], [V, 'fw', 'archmod'], [M, 'fw', 'mod'], [M, 'oot', 'villager'], [M, null, 'villager'], [S, 'zed', 'villager'], [A, 'fw', 'builder'], [A, 'oot', 'builder'], [P, 'fw', 'villager'], [N, 'fw', 'new'], [X, 'fw', 'villager']])
  is(await level(who, g) === want, `${Object.keys(P1).find((k) => P1[k] === who)} in ${g ?? 'the village'}: ${want}`, await level(who, g));
is(await isNew(N), 'someone who joined today is new, however old their Discord account');
is(!(await isNew(W[0])), 'after two days they aren’t');

console.log('As changes are published');
const ship = (who, d) => as(who, `select public.ship_draft('${d}', false)`);
await ship(M, await send(M)); is(await counted(M) === 0, 'a moderator’s own change, published by them, doesn’t count');
const p1 = await send(P, 'zed'); await ship(S, p1);
await ship(S, await send(S, 'zed'));
is(await counted(P) === 0 && await counted(S) === 0 && await level(P, 'zed') === 'villager', 'a starter’s approvals earn nobody a level, in their own game too');
is((await q(`select status from public.drafts where id = '${p1}'`))[0].status === 'stable', '...and still publish, as before');
await ship(M, await send(N));
is(await counted(N) === 1 && !(await isNew(N)) && await level(N, 'fw') === 'builder', 'a first change let in by a chosen moderator counts at once, and they aren’t new any more');
await db.exec(`update public.moderators set appointed_at = now() where profile_id = '${S}'`);
await q(`select public.rebuild_counted_changes()`);
is(await counted(P) === 0, 'choosing the starter as a moderator later doesn’t make their earlier approvals count');
await db.exec(`update public.moderators set appointed_at = null where profile_id = '${S}'`);
const b = (await q(`insert into public.draft_batches (source, game_id, block_key, title, author_id, status) values ('My notes', 'fw', 'units', 'Sheet', '${P}', 'open') returning id`))[0].id;
await db.exec(`insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, batch_id) values ('fw', 'units', 'fact', 'Row 1', '{"name":"Row 1"}', '${P}', 'open', '${b}'), ('fw', 'units', 'fact', 'Row 2', '{"name":"Row 2"}', '${P}', 'open', '${b}')`);
await as(M, `select public.ship_batch('${b}')`); is(await counted(P) === 2, 'a sheet’s rows count when it’s published');
await as(M, `select public.undo_batch('${b}', 'Wrong game')`); is(await counted(P) === 0, '...and stop when it’s undone');

console.log('Changes put back');
const Y = id('e'), Z = id('f');
await db.exec(`insert into auth.users (id) values ('${Y}'), ('${Z}'); update public.profiles set created_at = now() - interval '9 days' where id in ('${Y}', '${Z}')`);
/** A change to an entry (card empty: a new one), let in by the moderator. Gives the entry and the version it made. */
const change = async (author, name, card = null, action = 'edit') => {
  const base = card ? `(select revision_id from public.card_pointers where card_id = '${card}' and channel = 'stable')` : 'null';
  const x = (await as(author, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action, card_id, base_revision_id)
    values ('fw', 'units', 'fact', '${name}', '{"name":"${name}"}', '${author}', 'open', '${action}', ${card ? `'${card}'` : 'null'}, null) returning id`))[0].id;
  if (card && action === 'edit') await db.exec(`update public.drafts set base_revision_id = ${base} where id = '${x}'`);
  await ship(M, x);
  const rev = (await q(`select card_id c, id from public.card_revisions where draft_id = '${x}'`))[0];
  return { draft: x, card: rev?.c ?? card, rev: rev?.id };
};
const live = async (card) => (await q(`select revision_id r from public.card_pointers where card_id = '${card}' and channel = 'stable'`))[0]?.r ?? null;
const back = async (card, to) => as(M, `select public.revert_entry('${card}', ${to}, ${await live(card)}, 'Not right')`);
const both = async () => `${await counted(Y)},${await counted(Z)}`;
const e1 = await change(Y, 'Elm'), e2 = await change(Z, 'Elm Tree', e1.card);
is(await both() === '1,1', 'an entry, and a change on top of it: both count', await both());
await back(e1.card, e1.rev); is(await both() === '1,0', 'the change is put back: it stops counting, and the entry still does', await both());
await q(`select public.rebuild_counted_changes()`); is(await both() === '1,0', '...and made again from history, the same', await both());
const e3 = await change(Y, 'Elm Two', e1.card); is(await both() === '2,0', 'a change after that counts as usual', await both());
await back(e1.card, e2.rev); is(await both() === '1,1', 'their version is brought back: it counts again, and the one after the first put-back is out', await both());
await q(`select public.rebuild_counted_changes()`); is(await both() === '1,1', '...from history too', await both());
const gone = await change(Z, 'Elm Tree', e1.card, 'remove'); is(await both() === '1,2', 'an approved removal is a change like any other, and what it removed still counts', await both());
await as(M, `select public.restore_entry('${gone.draft}')`); is(await both() === '1,1', 'the entry is brought back: the removal stops counting', await both());
await q(`select public.rebuild_counted_changes()`); is(await both() === '1,1', '...from history too', await both());
await db.exec(`delete from public.counted_changes where author_id in ('${Y}', '${Z}')`);

await db.exec(`insert into public.game_blocks (game_id, block_key, page_key, title, type, icon) values ('fw', 'spare', null, 'Spare', 'characters', 'Users');
  insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, action, decided_by, decided_at) values ('fw', 'spare', 'fact', 'Delete Spare', '{"was":{"page":"units"}}', '${Z}', 'stable', 'remove_block', '${M}', now())`);
is(await counted(Z) === 1, 'deleting a Block counts');
await as(M, `select public.restore_block(id) from public.drafts where title = 'Delete Spare'`); is(await counted(Z) === 0, '...and stops when the Block is brought back');

console.log('Votes on a change');
const d = await send(C);
for (const w of W) await vote(w, d);
s = await scores(d);
is(s.u === 5 && s.cu === 0 && s.cs === 0, 'five week-old accounts: five votes, none that count, and it doesn’t move', s);
is((await q(`select status from public.drafts where id = '${d}'`))[0].status === 'open', '...and nothing is published');
await vote(A, d); await vote(M, d, -1);
s = await scores(d); is(s.cu === 1 && s.cd === 1, 'a builder’s vote and a moderator’s count', s);
const w1 = await send(W[0]); await ship(V, w1);
s = await scores(d); is(s.cu === 2 && s.u === 6, 'one of the five gets a change in: the vote they’d cast counts from then on', s);
const bv = (await q(`insert into public.draft_batches (source, game_id, block_key, title, author_id, status) values ('My notes', 'fw', 'units', 'Sheet', '${C}', 'open') returning id`))[0].id;
for (const who of [W[1], A]) await as(who, `insert into public.batch_votes (batch_id, voter_id, value) values ('${bv}', '${who}', 1)`);
const bs = (await as(null, `select ups::int u, counted_ups::int c from public.batch_scores where batch_id = '${bv}'`))[0];
is(bs.u === 2 && bs.c === 1, 'a sheet’s votes are split the same way', bs);
await db.exec(`delete from public.counted_changes where author_id = '${W[0]}'`);

console.log('Launching a game');
const want = (who, g) => as(who, `insert into public.game_votes (game_id) values ('${g}')`);
for (const w of W) await want(w, 'zed');
const lv = async (g) => { const x = (await as(null, `select votes v, counted c from public.launch_votes('${g}')`))[0]; return `${x.v},${x.c}`; };
is(await status('zed') === 'draft' && await lv('zed') === '5,0', 'five week-old accounts can’t launch a game', await lv('zed'));
const card = async (who) => (await as(who, `select public.game_vote_count('zed') c`))[0].c;
is(await card(null) === 0, 'the site from before shows the votes that count', await card(null));
for (const who of [A, B, V, H]) await want(who, 'zed');
is(await status('zed') === 'draft' && await lv('zed') === '9,4', 'four that count: still waiting', await lv('zed'));
is([await card(null), await card(A), await card(W[0]), await card(M), await card(P)].join() === '4,4,4,4,3', '...the site from before says 4, and 3 to someone whose own vote wouldn’t be the fifth', [await card(null), await card(A), await card(W[0]), await card(M), await card(P)]);
await db.exec(`create function public.no_launch() returns trigger language plpgsql as $$ begin raise exception 'not today'; end $$;
  create trigger no_launch before update on public.games for each row execute function public.no_launch()`);
await works(V, `select public.ship_draft('${await send(W[2])}', false)`, 'a launch that fails doesn’t stop the change publishing');
is(await counted(W[2]) === 1 && await status('zed') === 'draft', '...or counting, and the game still waits', [await counted(W[2]), await status('zed')]);
await db.exec(`drop trigger no_launch on public.games; delete from public.counted_changes where author_id = '${W[2]}'`);
const lines = async () => (await q(`select count(*)::int c from public.mod_log where action = 'game_launched'`))[0].c;
await ship(V, await send(W[1]));
is(await status('zed') === 'live' && await lines() === 0, 'one of the first five gets a change in: that’s five, and it launches in nobody’s name', [await status('zed'), await lines()]);
const joined = id('d');
await db.exec(`insert into auth.users (id) values ('${joined}')`);
await works(joined, `insert into public.game_votes (game_id) values ('yon')`, 'someone who joined today may vote, and the vote waits');
for (const who of [A, B, H, N]) await want(who, 'yon');
is(await status('yon') === 'draft', '...so four others aren’t enough');
await want(M, 'yon'); is(await status('yon') === 'live', 'the fifth vote that counts launches it');
is((await as(M, `select auth.uid() u`))[0].u === M, 'whoever voted is still signed in');

await db.exec(`insert into public.games (id, title, short_title, status, preset) values ('cap', 'Cap Quest', 'Cap', 'draft', 'custom');
  insert into public.write_log (who, kind) select '${P}', 'game_votes' from generate_series(1, 119)`);
await works(P, `insert into public.game_votes (game_id) values ('cap')`, 'a 120th vote for a game in an hour'); await as(P, `delete from public.game_votes where voter_id = '${P}'`);
await refused(P, `insert into public.game_votes (game_id) values ('cap')`, '...not another, and taking one back frees nothing', /120 votes an hour/);

await db.exec(`insert into public.games (id, title, short_title, status, preset) values ('app', 'App Quest', 'App', 'draft', 'custom')`);
for (const who of [A, B, H, N, C]) await want(who, 'app');
is(await status('app') === 'draft' && await lv('app') === '5,4', 'five votes, four that count', await lv('app'));
await as(F, `select public.appoint_moderator('${C}', 'fw')`);
is(await status('app') === 'live', 'the fifth is chosen as a moderator: it launches then');
is((await q(`select actor from public.mod_log where action = 'mod_added' and target = '${C}'`))[0].actor === F, '...and the log still says who chose them');
await as(F, `select public.remove_moderator('${C}', 'fw')`);

console.log('Blurring a picture');
const pic = '/games/fw/map.webp', blurred = async () => (await q(`select state from public.concern_pictures where ref = '${pic}'`))[0]?.state;
await db.exec(`delete from public.counted_changes where author_id in (${W.map((w) => `'${w}'`)})`);
const raise = (who) => as(who, `select public.raise_concern('${pic}')`);
for (const w of W) await raise(w);
is(await blurred() === 'shown', 'five week-old accounts can’t blur a picture');
is((await q(`select count(*)::int c from public.inbox where type = 'concern_new' and profile_id = '${V}'`))[0].c === 1, '...and staff still hear about it');
await raise(A); await raise(B); is(await blurred() === 'shown', 'two people whose word counts: not yet');
await raise(H); is(await blurred() === 'blurred', 'three: it blurs');
const con = (await q(`select max(id) i from public.concerns`))[0].i;
await as(V, `select public.decide_concern(${con}, 'restore')`); is(await blurred() === 'shown', 'staff put it back');
for (const who of [M, N, F]) await raise(who);
is(await blurred() === 'shown', '...and it stays, as before, whoever raises it next');

console.log('The trusted level, by hand');
const give = (who, g = 'fw', why) => `select public.give_level('${who}', ${g ? `'${g}'` : 'null'}${why ? `, '${why}'` : ''})`, take = (who, g = 'fw') => `select public.take_level('${who}', ${g ? `'${g}'` : 'null'})`;
await refused(null, give(P), 'a visitor can’t give it');
for (const [who, g, m] of [[A, 'fw', 'a builder'], [S, 'zed', 'a new game’s starter, in their own game,'], [M, 'oot', 'a moderator of another game']]) {
  await refused(who, give(P, g), `${m} can’t give it`, /Only this game/); await refused(who, take(P, g), '...nor take it', /Only this game/);
}
await refused(M, give(P, null), 'a game’s moderator can’t give it for the whole village', /whole village/);
for (const who of [M, V, F]) await refused(who, give(who), 'nobody gives it to themselves', /Someone else/);
await refused(M, give(V), 'nor to someone who moderates here', /already moderate/);
await works(M, give(P, 'fw', 'Knows the game'), 'a chosen moderator gives it in their game');
is(await level(P, 'fw') === 'trusted' && await level(P, 'oot') === 'villager', 'it holds in that game only');
is(!(await q(`select public.counts_as_voter('${P}') x`))[0].x, 'it doesn’t make their votes count by itself: a change in an app does');
await refused(M, give(P), 'not twice', /already have it/);
await refused(P, take(P), 'its holder can’t touch it', /Only this game/);
await works(M, give(joined), 'given to someone new'); 
const role = async (g) => (await q(`select public.limit_role('draft', '${joined}', ${g ? `'${g}'` : 'null'}) r from set_config('request.jwt.claims', '{"sub":"${joined}"}', false)`))[0].r;
is([await role('fw'), await role('oot'), await role(null)].join() === 'villager,new,new', '...they aren’t new in that game, and still are in every other', [await role('fw'), await role('oot'), await role(null)]);
is(await level(joined, 'oot') === 'new', '...by their level too');
await works(V, give(joined, null), 'an ArchMod trusts them everywhere'); is(await role('oot') === 'villager' && !(await isNew(joined)), '...and they’re new nowhere');
await works(V, take(joined, null), '...and takes that back');
await db.exec(`select set_config('request.jwt.claims', '', false)`);
await works(V, take(P), 'an ArchMod takes it');
is(await level(P, 'fw') === 'villager' && (await q(`select count(*)::int c from public.level_marks where profile_id = '${P}' and ended_by = '${V}' and given_by = '${M}'`))[0].c === 1, 'it ends, and who gave and who took it stay written down');
await refused(V, take(P), 'not twice', /don't have it/);
await works(V, give(P, null), 'an ArchMod gives it for the whole village'); is(await level(P, 'oot') === 'trusted', '...and it holds everywhere');
const log = await q(`select action a, actor, target from public.mod_log where action like 'level_%' order by id`);
is(log.map((x) => x.a).join() === 'level_given,level_given,level_given,level_taken,level_taken,level_given' && log[0].actor === M && log[0].target === P, 'each one is in the log, with who did it', log);
await db.exec(`insert into public.write_log (who, kind) select '${M}', 'level' from generate_series(1, 28)`);
await refused(M, give(A), '30 a day at most', /30 today/); await refused(M, take(joined), '...taking counts too', /30 today/);

console.log('Straight at the tables');
for (const [who, m] of [[null, 'a visitor'], [P, 'a stranger'], [S, 'a new game’s starter'], [M, 'a moderator']]) {
  for (const t of ['counted_changes', 'level_marks']) await refused(who, `select * from public.${t}`, `${m} can’t read ${t}`);
  await refused(who, `insert into public.counted_changes (draft_id, author_id, game_id, counted_at) values ('${d}', '${C}', 'fw', now())`, '...nor write a change that counts');
  await refused(who, `update public.counted_changes set author_id = '${P}'`, '...nor change one'); await refused(who, `delete from public.counted_changes`, '...nor delete one');
  await refused(who, `insert into public.level_marks (profile_id, game_id) values ('${P}', 'zed')`, '...nor give a level');
  await refused(who, `update public.level_marks set ended_at = now()`, '...nor end one'); await refused(who, `delete from public.level_marks`, '...nor delete one');
  for (const f of [`level_of('${P}', 'fw')`, `counts_as_voter('${P}')`, `counting_voters()`, `is_new_account('${P}')`, `is_new_in('${P}', 'fw')`, `rebuild_counted_changes()`, `count_one(null)`, `change_stands(null)`, `could_let_in('${P}', 'fw', now())`, `launch_by_votes('zed')`, `launch_waiting('${P}')`, `may_give_level('fw')`])
    await refused(who, `select public.${f}`, `...nor call ${f.split('(')[0]}`);
}
await refused(S, `insert into public.drafts (game_id, block_key, kind, title, content, author_id, status, decided_by) values ('zed', 'units', 'fact', 'Sneak', '{"name":"Sneak"}', '${S}', 'stable', '${F}')`, 'nobody writes a change that’s published already');
const ds = await send(P, 'zed');
await refused(S, `update public.drafts set status = 'stable', decided_by = '${F}' where id = '${ds}'`, 'nor publishes one in the Admin’s name', /Publish button|signed by/);
await works(C, `select counted_ups from public.draft_scores limit 1`, 'signed in, the totals read'); await works(null, `select * from public.batch_vote_counts()`, 'signed out too');

// Publishing never waits on the count.
await db.exec(`alter table public.counted_changes rename to counted_changes_gone`);
const last = await send(C); await works(M, `select public.ship_draft('${last}', false)`, 'if counting ever breaks, a change still publishes');
await db.close();
