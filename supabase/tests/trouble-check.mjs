// Checks the errors kept for staff and the calls about serious reports (20270201000000_trouble.sql) on an in-memory Postgres: every direct read
// and write as a visitor, a stranger, a game's starter, a chosen mod, an ArchMod and the Admin; the counts; and the caps.
// Usage: node supabase/tests/trouble-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270201000000_trouble.sql';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1).rows?.[0]; } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

const id = (n) => [8, 4, 4, 4, 12].map((k) => String(n).repeat(k)).join('-');
const [A, B, S, G, V, F] = [1, 2, 3, 4, 5, 6].map(id), SERVER = 'server';
const q = async (text) => (await db.query(text)).rows;
const as = (who, text) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who && who !== SERVER ? who : '']);
  await tx.exec(`set local role ${who === SERVER ? 'service_role' : who ? 'authenticated' : 'anon'}`);
  return (await tx.query(text)).rows;
});
const attempt = async (who, text) => { try { return await as(who, text); } catch (e) { return e.message; } };
const refused = async (who, text, m, why = /permission denied/) => { const r = await attempt(who, text); is(typeof r === 'string' && why.test(r), m, r); };
await db.exec(`
  insert into auth.users (id) values ${[A, B, S, G, V, F].map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '1 year';
  insert into public.games (id, title, short_title, status, preset) values ('fw', 'Weave', 'Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${V}', null, null), ('${G}', 'fw', now()), ('${S}', 'fw', null);
  update public.profiles set is_founder = true where id = '${F}';
`);
const before = (await q(`select count(*)::int n from public.flags`))[0].n;
for (const again of [false, true]) { const r = await run(mine); is(Object.values(r).every((x) => x === true), again ? 'runs twice' : 'its own readout is all true', r); }
is((await q(`select count(*)::int n from public.flags`))[0].n === before && (await q('select count(*)::int n from public.trouble'))[0].n === 0, 'running it changes and keeps nothing');

const keep = (o = {}) => {
  const x = { browser: true, same: 'a', name: 'TypeError', line: 'x is not a function', stack: 'go src/a.js:1:2', path: '/forums', build: 'abc1234', times: 1, ...o };
  return `select public.keep_trouble(${x.browser}, '${x.same}', '${x.name}', '${x.line}', '${x.stack}', '${x.path}', '${x.build}', ${x.times}) as more`;
};
const told = async (o) => (await as(SERVER, keep(o)))[0].more;
const ago = (by) => db.exec(`update public.trouble set first_at = first_at - interval '${by}', last_at = last_at - interval '${by}', told = array(select x - interval '${by}' from unnest(told) x)`);
const count = async (where = 'true') => (await q(`select count(*)::int n from public.trouble where ${where}`))[0].n;
const clear = () => db.exec('truncate public.trouble');

console.log('An error is kept once, and counted');
is(await told() === 0, 'the first is told');
is(await told({ path: '/g/fw/items' }) === null && await told({ times: 5 }) === null, 'the same one again within 10 minutes is not');
{ const [r] = await q('select * from public.trouble'); is(r.times === 7 && r.held === 6 && await count() === 1, 'one row, all counted', r); }
await told({ path: '/g/fw/items', build: 'def5678' });
{ const [r] = await q('select * from public.trouble'); is(r.path === '/g/fw/items' && r.build === 'def5678', 'it says the latest page and deploy', r); }
await ago('11 minutes');
is(await told() === 7, '11 minutes later it is told again, with how many were held');
is(await told({ browser: false }) === 0 && await count() === 2, 'the same words on the server are another one');
is(await told({ same: 'long', line: 'x'.repeat(5000), stack: 'y'.repeat(5000), name: 'N'.repeat(99), path: '/' + 'p'.repeat(999), build: 'b'.repeat(99) }) === 0, 'far too long is cut, not refused');
is(await told({ same: 'many', times: 2147483647 }) === 999, 'a made-up count is held to 1000');

console.log('The caps');
await clear();
let yes = 0;
for (let i = 0; i < 40; i++) if (await told({ same: `b${i}` }) !== null) yes++;
is(yes === 20 && await count() === 20, 'browsers: 20 new ones an hour are kept and told, no more', [yes, await count()]);
yes = 0;
for (let i = 0; i < 80; i++) if (await told({ browser: false, same: `s${i}` }) !== null) yes++;
is(yes === 10 && await count('not browser') === 60, 'the server still has its own 10 messages, and 60 kept', [yes, await count('not browser')]);
for (let h = 0; h < 8; h++) { await ago('61 minutes'); for (let i = 0; i < 25; i++) await told({ same: `h${h}-${i}` }); }
is(await count('browser') === 100 && await count('not browser') === 60, 'a flood from browsers never passes 100, and takes nothing of the server\'s', [await count('browser'), await count('not browser')]);
is(await count(`browser and same = md5('h7-0')`) === 1 && await count(`browser and same = md5('b0')`) === 0, 'the quietest made room');
await db.exec(`update public.trouble set last_at = now() - interval '15 days' where not browser`);
await as(SERVER, 'select public.tidy_trouble()');
is(await count('not browser') === 0 && await count('browser') === 100, 'after 14 days it goes');

await as(SERVER, keep({ browser: false, same: 'quiet' }));
await db.exec(`update public.trouble set last_at = now() - interval '2 days' where not browser`);
console.log('Who reads and writes');
const WHO = [[null, 'a visitor'], [A, 'a stranger'], [S, "the game's starter"], [G, 'a chosen mod'], [V, 'an ArchMod'], [F, 'the Admin']];
await db.exec(`insert into public.flags (profile_id, reason, reporter_id) values ('${B}', 'threat', '${A}')`);
await as(SERVER, 'select * from public.claim_serious()');
const row = `(browser, same, name, line, stack, path, build) values (true, 'z', 'E', '', '', '', '')`;
for (const [who, name] of WHO) {
  for (const t of ['trouble', 'serious_calls']) {
    await refused(who, `select * from public.${t}`, `${name} can't read ${t}`);
    await refused(who, `delete from public.${t}`, '...nor delete from it');
  }
  await refused(who, `insert into public.trouble ${row}`, '...nor write an error');
  await refused(who, `update public.trouble set times = 1`, '...nor change one');
  await refused(who, `insert into public.serious_calls (flag_id, told_at) select id, now() from public.flags`, '...nor mark a report as told');
  await refused(who, `update public.serious_calls set told_at = now()`, '...nor by changing it');
  for (const f of [keep(), 'select * from public.claim_serious()', `select public.serious_told('{1}')`, 'select public.tidy_trouble()']) await refused(who, f, `...nor by ${/public\.(\w+)/.exec(f)[1]}`);
  if (who === V || who === F) { const r = await attempt(who, 'select * from public.staff_trouble()'); is(r.length === 101 && r[0].last_at >= r[99].last_at && !r[100].browser && !('same' in r[0]), `${name} reads the list, newest first, and a full side of browsers' doesn't push the server's off it`, r.length); }
  else await refused(who, 'select * from public.staff_trouble()', `${name} doesn't read the list`, who ? /for the ArchMods/ : /permission denied/);
}
for (const t of ['trouble', 'serious_calls']) await refused(SERVER, `select * from public.${t}`, `the server has no way to ${t} but the functions`);
await refused(SERVER, `insert into public.trouble ${row}`, '...nor writes past them');

console.log('Calls about serious reports');
await db.exec('truncate public.serious_calls; delete from public.flags;');
const flag = async (who, reason, by = A) => (await q(`insert into public.flags (profile_id, reason, reporter_id) values ('${who}', '${reason}', '${by}') returning id`))[0].id;
const claim = () => as(SERVER, 'select * from public.claim_serious()');
const one = await flag(B, 'threat'); await flag(S, 'rude'); await flag(F, 'private');
{ const r = await claim(); is(r.length === 1 && Number(r[0].flag_id) === Number(one) && r[0].reason === 'threat' && Object.keys(r[0]).length === 2, 'only the serious one, its number and reason; not an everyday one, nor one about the Admin', r); }
is((await claim()).length === 0, 'taken: nobody else tells of it too');
await db.exec(`update public.serious_calls set claimed_at = now() - interval '6 minutes'`);
is((await claim()).length === 1, "one that wasn't sent comes round again after five minutes");
await as(SERVER, `select public.serious_told('{${one}}')`);
await db.exec(`update public.serious_calls set claimed_at = now() - interval '6 minutes'`);
is((await claim()).length === 0, 'told once, it never does');
const two = await flag(S, 'child', B);
await db.exec(`update public.flags set status = 'resolved' where id = ${two}`);
is((await claim()).length === 0, 'one that was closed first needs no call');
await db.exec(`update public.flags set status = 'open' where id = ${two}`);
await db.exec(`update public.serious_calls set told_at = now()`);
for (let i = 0; i < 20; i++) { const f = (await q(`insert into public.flags (profile_id, reason, reporter_id, status) values ('${B}', 'threat', '${G}', 'resolved') returning id`))[0].id; await db.exec(`insert into public.serious_calls (flag_id, told_at) values (${f}, now() - interval '${i} minutes')`); }
is((await claim()).length === 0, '20 calls in an hour, and it waits');
await db.exec(`update public.serious_calls set told_at = told_at - interval '1 hour'`);
is((await claim()).length === 1, '...but comes with the next one after that');
