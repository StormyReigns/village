// Checks one name each (20270124000000_one_name_each.sql) on an in-memory Postgres: names compared as they look, changing one by the
// app's own write and every other way in, someone new with any name at all, and the people who run the village.
// Usage: node supabase/tests/one-name-each-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2], mine = '20270124000000_one_name_each.sql';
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

const id = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [A, B, S, G, V, F, X] = [1, 2, 3, 4, 5, 6, 7].map(id), SEED = '5eed0000-0000-4000-8000-000000000001';
const q = async (text, v) => (await db.query(text, v)).rows;
const as = (who, text, v) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text, v)).rows;
});
const attempt = (who, text, v) => as(who, text, v).catch((e) => e.message);
const TAKEN = /^Another villager goes by that/, STAFF = /pass for/, DENIED = /permission denied/;
const me = async (who) => (await q(`select username u, display_name n from public.profiles where id = '${who}'`))[0];
const free = () => db.exec(`delete from public.write_log where kind = 'name'`);
const name = (who, n) => attempt(who, `update public.profiles set display_name = $1 where id = '${who}' returning display_name n`, [n]);
const refuse = async (who, n, why, m = `"${n}" is refused`) => { await free(); const had = (await me(who)).n, r = await name(who, n); is(typeof r === 'string' && why.test(r) && (await me(who)).n === had, m, r); };
const accept = async (who, n, m = `"${n}" is fine`) => { await free(); const r = await name(who, n); is(Array.isArray(r) && r.length === 1, m, r); };
let next = 100;
const join1 = async (n, more = {}) => { const who = id(next++); let failed; try { await q('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [who, JSON.stringify({ ...(n === undefined ? {} : { full_name: n }), ...more })]); } catch (e) { failed = e.message; } return { who, failed, ...(await me(who)) }; };

// F is the Admin (no moderator row), V an ArchMod, G appointed in S's game. B and X already share a name.
await db.exec(`insert into auth.users (id) values ${[A, B, S, G, V, F, X, SEED].map((x) => `('${x}')`)}; update public.profiles set created_at = now() - interval '90 days';
  update public.profiles set is_founder = true, username = 'matt_h', display_name = 'Matt' where id = '${F}'; update public.profiles set display_name = 'Willow' where id = '${V}';
  update public.profiles set display_name = 'Kestrel', username = 'lettuce_lena' where id = '${S}'; update public.profiles set display_name = 'Juniper' where id in ('${B}', '${X}'); update public.profiles set display_name = 'Marigold' where id = '${SEED}';
  insert into public.moderators (profile_id, game_id) values ('${V}', null);`);
const GAME = (await as(S, `select public.start_game('Hades', 'Hades', 'PC', '2020-09-17', 'Roguelike', 'fantasy') as id`))[0].id;
await as(V, `select public.appoint_moderator('${G}', '${GAME}')`);

console.log('Running it');
const all = () => q('select to_jsonb(p)::text r from public.profiles p order by id').then(JSON.stringify), was = await all();
for (const when of ['running it', 'running it again']) {
  const { names_that_clash_now: n, ...rest } = await run(mine) ?? {};
  is(Object.values(rest).length === 6 && Object.values(rest).every((v) => v === true), `${when}: the readout says true on every line`, rest); is(Number(n) === 2, '...and counts the two who share a name', n);
}
is(await all() === was, 'it renames nobody');
const listed = readFileSync(join(dir, mine), 'utf8').split('\n').filter((l) => /^--   (select p\.id|where public)/.test(l)).map((l) => l.slice(4)).join('\n');
const list = await q(listed);
is(list.map((r) => r.id).sort().join() === [B, X].join() && list[0].same_name === list[1].same_name && !JSON.stringify(list).includes('Juniper'), 'the list of clashes is by account only', list);
for (const f of files.filter((f) => f > mine)) await run(f);

console.log('As they look');
const key = async (n) => (await q('select public.name_key($1) k', [n]))[0].k;
for (const [n, k] of [['Lena', 'lena'], ['LÉNA', 'lena'], ['L.e_n-a!', 'lena'], ['Ｌｅｎａ', 'lena'], ['𝐋𝐞𝐧𝐚', 'lena'], ['ⓛⓔⓝⓐ', 'lena'], ['ʟᴇɴᴀ', 'lena'], ['Lеnа', 'lena'], ['ΚΑΤΕ', 'kate'], ['Øle', 'ole'], ['Straße', 'strasse'], ['Lena 🌸', 'lena'], ['🌸✨', ''], ['...', ''], ['レナ', 'レナ'], ['がく', 'がく'], ['한국', '한국'], ['सीता', 'सीता'], ['', ''], [null, '']]) is(await key(n) === k, `${JSON.stringify(n)} is ${JSON.stringify(k)}`, await key(n));
is(await key('かく') !== await key('がく') && await key('सीता') !== await key('सात'), 'other alphabets keep their own marks');
const abc = 'авекмнорстухіјѕԁԛԝһӏαβεζικμνορτυχω';
is((await Promise.all([...abc].map(async (c) => await key(c) === await key(c.toUpperCase()) && /^[a-z]$/.test(await key(c))))).every(Boolean), 'a look-alike letter and its capital are the same one of ours');
is((await Promise.all([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ'].map(key))).join('') === 'abcdefghijklmnoprstuvwyz', 'small capitals, each to its own', (await Promise.all([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ'].map(key))).join(''));

console.log('Changing a name');
for (const n of ['Kestrel', 'kestrel', ' KESTREL ', 'Kestrel!', 'Kеstrеl', 'Ｋｅｓｔｒｅｌ', 'K e s t r e l', 'Lettuce Lena', 'lettuce_lena', 'Kestrel 🌸']) await refuse(A, n, TAKEN);
for (const n of ['🌸', '...', '＿＿']) await refuse(A, n, /at least one letter or number/);
for (const n of ['', '  ', '\u200B', 'x'.repeat(41)]) await refuse(A, n, /1 to 40/, `${JSON.stringify(n.slice(0, 5))}, ${n.length} long, is refused`);
for (const n of ['Lena', 'Kestrel 2', 'Kestrels', 'レナ', 'सीता', '7', 'Marigold', 'Ada']) await accept(A, n);
await refuse(A, 'Juniper', TAKEN, 'a name two people share already is nobody else’s'); await accept(B, 'Juniper Bee', 'one of the two may change it'); await accept(X, 'juniper', 'and the other then has it, in other capitals too');
await db.exec(`update public.profiles set display_name = 'Juniper' where id = '${B}'`); await free();
for (const [t, m] of [[`display_name = display_name, username = username, hide_planted = true`, 'someone whose name clashes saves their profile as before'], [`display_name = 'Juniper ', username = 'bee_b'`, '...and picks another username beside it'], [`picture = 'none'`, '...and their picture']]) { const r = await attempt(B, `update public.profiles set ${t} where id = '${B}' returning id`); is(Array.isArray(r) && r.length === 1, m, r); }
is((await q(`select 1 from public.write_log where kind = 'name'`)).length === 1, 'only the real change is counted');
await free(); const u = (who, n) => attempt(who, `update public.profiles set username = '${n}' where id = '${who}' returning id`);
for (const [n, why] of [['kestrel', TAKEN], ['k_e_strel', TAKEN], ['matt_admin', STAFF], ['m4tt_h', null], ['lettuce_lena', /duplicate|unique/]]) { const r = await u(A, n); is(why ? typeof r === 'string' && why.test(r) : Array.isArray(r), `username ${n}: ${why ? 'refused' : 'fine'}`, r); }
await free(); let n = 0; for (let i = 0; i < 12; i++) if (Array.isArray(await name(A, `Ada ${i + 10}`))) n++; is(n === 10, '10 changes a week, as before', n);
await free(); for (let i = 0; i < 12; i++) await name(A, 'Kestrel'); await accept(A, 'Ada', 'a refused name isn’t counted');

console.log('Who may');
for (const [who, m] of [[null, 'a visitor'], [A, 'a stranger'], [S, "a game's starter"], [G, 'its appointed mod']]) {
  const r = await attempt(who, `update public.profiles set display_name = 'Mine now' where id = '${X}' returning id`); is((typeof r === 'string' ? DENIED.test(r) : r.length === 0) && (await me(X)).n === 'juniper', `${m} can't change someone else's name`, r);
  for (const t of [`select public.name_taken('Kestrel', null)`, `select public.first_name_free('Kestrel', null)`, `select public.staff_like_name('Matt', null)`, `insert into public.profiles (id, username, display_name) values ('${id(99)}', 'copy', 'Kestrel')`]) { const e = await attempt(who, t); is(typeof e === 'string' && /permission denied|row-level security/.test(e), `...or ${t.slice(0, 40)}...`, e); }
  if (who) await refuse(who, 'Willow', STAFF, '...or take an ArchMod\'s name');
}

console.log('The people who run the village');
for (const n of ['Village Staff', 'Ｖｉｌｌａｇｅ Ｓｔａｆｆ', 'Mаtt', 'Matt', 'Matt.', 'Matt (Admin)', 'mattadmin', 'Admin Matt', 'Matt Admin 2', 'ᴍᴏᴅᴇʀᴀᴛᴏʀ', 'Moderator 2', 'M0derator', 'Adm1n', 'Viilage', 'WiIIow', 'Willow - Village Team', 'matt_h', 'OoT Mods', 'ArchMod']) await refuse(A, n, STAFF);
for (const n of ['Matthew', 'Matt 2', 'Mattea', 'Willowbrook', 'Modest', 'Villager Vi', 'Administer', 'Staffordshire', 'Badmin']) await accept(A, n);
await accept(F, 'Village staff', 'the Admin may use one'); await refuse(V, 'Kestrel', TAKEN, 'and an ArchMod can\'t take a villager\'s'); await accept(F, 'Matt', 'the Admin\'s own name, back again');
await db.exec(`update public.profiles set display_name = '🌸' where id = '${V}'`); await accept(A, 'Ada', 'someone on the team with no letters in their name stops nobody'); await db.exec(`update public.profiles set display_name = 'Willow' where id = '${V}'`);

console.log('Someone new');
const joins = async (n, want, m = `"${n}" joins as ${want === null ? 'their username' : `"${want}"`}`, more) => { const j = await join1(n, more); is(!j.failed && j.u === 'villager_' + j.who.slice(0, 8) && (j.n ?? null) === want, m, j); return j; };
await joins('Alex', 'Alex'); await joins('Alex', 'Alex 2'); await joins('ALEX', 'ALEX 3'); await joins('Аlех', 'Аlех 4', 'one with look-alike letters is numbered too'); await joins('Alex 2', 'Alex 2 2');
await joins('Matt', 'Matt 2', 'someone from Discord called as the Admin is');
for (const n of ['🌸🌸', '...', '', '\u200B', 'Moderator', 'Matt (Admin)', 'Village', undefined, null, 7, ['x'], { a: 1 }].slice(0, 9)) await joins(n, null, `${JSON.stringify(n) ?? 'no name at all'} joins as their username`);
for (const odd of [7, ['x'], { a: 1 }, true, 'a\u0301'.repeat(5000), '%s\\1$&', "'; drop table profiles; --"]) { const j = await join1(odd); is(!j.failed && j.u, `an odd one (${JSON.stringify(odd)?.slice(0, 24)}) joins all the same`, j); }
const long = 'y'.repeat(200); await joins(long, 'y'.repeat(40), '200 characters are cut to 40'); const l2 = await joins(long, 'y'.repeat(36) + ' 2', 'and a second one still fits its number'); is(l2.n.length <= 40, '...in 40');
const pic = await join1('Pia', { avatar_url: 'https://cdn.discordapp.com/avatars/1/a_b2.png' }); is((await q(`select avatar_url a from public.profiles where id = '${pic.who}'`))[0].a.endsWith('a_b2.png'), 'a Discord picture is kept as before');
await db.exec(`update public.profiles set username = 'villager_${id(next).slice(0, 8)}' where id = '${A}'`); const took = await join1('Rue'); is(!took.failed && took.n === 'Rue' && /^villager_[0-9a-f]{15}$/.test(took.u), 'somebody already has the very username: they join with a longer one', took);
for (const fn of ['name_taken(text, uuid, boolean)', 'staff_like_name(text, uuid)', 'name_key(text)']) {
  const def = (await q(`select pg_get_functiondef('public.${fn}'::regprocedure) d`))[0].d;
  if (fn.startsWith('name_key')) continue;
  await db.exec(`create or replace function public.${fn.replace('text,', 't text,').replace(' uuid', ' who uuid').replace(' boolean', ' p_usernames boolean default true')} returns boolean language plpgsql stable security definer set search_path = public as $$ begin raise exception 'broken'; end $$`);
  const j = await join1('Sage'); is(!j.failed && j.n === null && j.u, `with ${fn.split('(')[0]} broken, they still join, as their username`, j); await db.exec(def);
}
await joins('Sage', 'Sage', 'and mended, with their name');
await db.exec(`insert into auth.users (id, raw_user_meta_data) select ('00020000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, jsonb_build_object('name', 'q' || n) from generate_series(2, 999) n;
  update public.profiles set display_name = 'Sam ' || substr(display_name, 2) where id::text like '00020000%'; analyze public.profiles;`);
await joins('Sam', 'Sam', 'numbers alone leave the name itself free'); const t0 = Date.now(); await joins('Sam', null, 'every number to 999 taken: they join as their username'); is(Date.now() - t0 < 3000, '...without a long wait', Date.now() - t0);
