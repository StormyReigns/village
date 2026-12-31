// Checks 20270105000000_concerns.sql (Build 52, docs/staff.md, "Concerns"): a quick concern and Undo, blurring at 3 people, the full form
// signed out and its caps, a mod's Blur, Restore, Remove and Swap, the log, the uploader's note, the files' rules; each also tried
// straight at the tables, as a visitor, a stranger and a new game's starter.
// Usage: node supabase/tests/concerns-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.endsWith('_concerns.sql'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
  grant usage on schema auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const run = async (f) => { try { return (await db.exec(readFileSync(join(dir, f), 'utf8'))).at(-1); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);

// U adds the pictures; A, B, C, D play; K joined today; S started a game; M is a mod of fw, N of oot; V an ArchMod; F the Founder (Admin).
const id = (n) => [8, 4, 4, 4, 12].map((k) => n.repeat(k)).join('-');
const people = { U: id('1'), A: id('2'), B: id('3'), C: id('4'), K: id('5'), S: id('6'), M: id('7'), N: id('8'), V: id('9'), F: id('a'), D: id('b') };
const { U, A, B, C, K, S, M, N, V, F, D } = people, name = Object.fromEntries(Object.entries(people).map(([k, v]) => [v, k]));
await db.exec(`
  insert into auth.users (id) values ${Object.values(people).map((x) => `('${x}')`)};
  update public.profiles set created_at = now() - interval '1 year' where id <> '${K}';
  insert into public.games (id, title, short_title, status, preset) values ('fw', 'Fortune''s Weave', 'Weave', 'live', 'tactics-rpg'), ('oot', 'Ocarina of Time', 'Ocarina', 'live', 'tactics-rpg'), ('zed', 'Zed Quest', 'Zed', 'draft', 'custom');
  insert into public.moderators (profile_id, game_id, appointed_at) values ('${V}', null, null), ('${M}', 'fw', now()), ('${N}', 'oot', now()), ('${S}', 'zed', null);
  update public.profiles set is_founder = true where id = '${F}';
  insert into public.app_pages (game_id, page_key, title, short, icon, position) values ('fw', 'units', 'Units', 'Units', 'Users', 1);
  insert into public.game_blocks (game_id, block_key, page_key, title, type, icon) values ('fw', 'units', 'units', 'Units', 'characters', 'Users');
`);
const q = async (text) => (await db.query(text)).rows;
const as = (who, text, headers) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true), set_config('request.headers', '${headers ? JSON.stringify(headers) : ''}', true);`);
  return (await tx.query(text)).rows;
});
async function refused(who, text, m, why = /permission denied|row-level security/) { try { await as(who, text); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } }
async function works(who, text, m, headers) { try { const r = await as(who, text, headers); is(true, m); return r; } catch (e) { is(false, m, e.message); return []; } }

await run(mine);
const readout = (await run(mine)).rows[0];
is(Object.values(readout).every((v) => v === true), 'it runs twice and its readout is all true', readout);
is((await q(`select (select count(*) from public.mod_log) + (select count(*) from public.inbox) + (select count(*) from public.concerns) as n`))[0].n == 0, 'running it logs, sends and blurs nothing');
// The rest is checked on the database as it is now, up to the file that moves visitors' forms to the site's server (rights-form-check.mjs has that).
for (const f of files.filter((f) => f > mine && f < '20270126000000')) await run(f);

let n = 0;
/** A new picture by someone, in a bucket and folder; its ref. */
const picture = async (who = U, folder = 'fw', bucket = 'guide-pictures') => {
  const file = `${folder}/${who}/${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000.webp`;
  await db.exec(`insert into storage.objects (bucket_id, name) values ('${bucket}', '${file}')`);
  return `${bucket}/${file}`;
};
const lit = (x) => (x === undefined || x === null ? 'null' : `'${String(x).replaceAll("'", "''")}'`);
const raise = (ref, card, msg, page) => `select public.raise_concern(${lit(ref)}, ${lit(card)}, ${msg ?? 'null'}, ${lit(page)}) r`;
const form = (o = {}) => `select public.raise_rights_concern(${lit(o.name ?? 'Rita Holder')}, ${lit(o.email ?? 'rita@studio.example')}, ${lit(o.work ?? 'The key art')}, ${lit(o.place)}, ${lit(o.statement ?? 'It is mine.')}, ${lit('device' in o ? o.device : id('c'))}, ${lit(o.ref)}) r`;
const decide = (cid, what, note) => `select public.decide_concern(${cid}, '${what}', ${lit(note)})`;
const state = async (ref) => (await q(`select state from public.concern_pictures where ref = '${ref}'`))[0]?.state;
const out = async (ref, who = null) => (await as(who, `select state from public.pictures_out() where ref = '${ref}'`))[0]?.state;
const notes = async (who, type) => q(`select type, payload from public.inbox where profile_id = '${who}' ${type ? `and type = '${type}'` : ''} order by id desc`);
const lines = async (ref) => (await q(`select action, actor, subject, reason from public.mod_log where ref = '${ref}' order by id`));
const later = () => db.exec(`delete from public.write_log`);

console.log('A quick concern');
const card = (await q(`insert into public.cards (game_id, block_key, slug) values ('fw', 'units', 'ash') returning id`))[0].id;
const p1 = await picture();
await db.exec(`with r as (insert into public.card_revisions (card_id, content) values ('${card}', '{"name":"Ash","icon":"https://x.test/storage/v1/object/public/${p1}"}') returning id) insert into public.card_pointers (card_id, channel, revision_id) select '${card}', 'stable', id from r`);
await refused(null, raise(p1), "a visitor can't send the quick one");
const c1 = (await works(A, raise(p1, card, null, '/g/fw/units'), 'a player raises one in one tap'))[0].r;
is(c1.blurred === false && !(await out(p1)) && (await as(A, `select * from public.my_concerns()`))[0]?.ref === p1 && !(await as(B, `select * from public.my_concerns()`)).length, 'it blurs for them and nobody else', c1);
is((await as(A, raise(p1, card)))[0].r.id === c1.id && (await q(`select count(*) n from public.concerns`))[0].n == 1, 'a double tap is one concern');
await works(A, `select public.concern_reason(${c1.id}, 'copyright')`, 'a reason can follow');
await refused(B, `select public.concern_reason(${c1.id}, 'mine')`, "...but not on someone else's", /isn't open/);
await refused(A, `select public.concern_reason(${c1.id}, 'ugly')`, '...and only the four', /Pick one/);
const told = async (ref) => (await q(`select distinct profile_id from public.inbox where type = 'concern_new' and payload ->> 'key' = '${ref}'`)).map((r) => name[r.profile_id]).sort().join('');
is(await told(p1) === 'FMV', "the game's mod, the ArchMod and the Admin hear of it", await told(p1));
is((await notes(M))[0].payload.body === 'Ash, in Weave', '...and where it is', (await notes(M))[0].payload);
is((await notes(U)).length === 0, 'whoever added it hears nothing yet');
is((await lines(p1)).every((l) => l.actor === null) && (await lines(p1)).map((l) => l.action).join() === 'concern_raised,concern_reason', 'the log has it, without who raised it', await lines(p1));
await refused(B, `select public.undo_concern(${c1.id})`, "nobody undoes someone else's", /isn't yours/);
await works(A, `select public.undo_concern(${c1.id})`, 'Undo');
is(!(await as(A, `select * from public.my_concerns()`)).length && !(await as(V, `select * from public.staff_concerns()`)).length && !(await q(`select 1 from public.inbox where type = 'concern_new' and read_at is null`)).length, '...shows it again, and staff have nothing waiting');
for (const [bad, m] of [['guide-pictures/fw/' + U + '/nothing.webp', 'a picture that is not there'], ['https://x.test/a.png', 'a picture from elsewhere'], ['guide-pictures/fw/../../a', 'a path that climbs'], ['/games/nope/a.webp', 'a game that is not there']]) await refused(A, raise(bad), m, /isn't (here|one of)/);
await refused(A, raise(null), 'nothing at all', /isn't here/);
is((await works(A, raise('/games/fw/cover.webp'), 'a picture that came with the site'))[0].r.id > 0, '...counts too');
const w1 = (await works(B, raise(null, card), "an entry's words"))[0].r;
is(w1.blurred === false, '...blur nothing');
const m1 = (await as(U, `insert into public.chat_messages (game_id, author_id, body, attachments) values ('fw', '${U}', 'Look', '[{"path":"${p1.replace('guide-pictures/', '')}","w":1,"h":1}]') returning id`))[0].id;
const c2 = (await as(B, raise(p1, null, m1)))[0].r.id;
is((await q(`select message_id from public.concerns where id = ${c2}`))[0].message_id === m1, 'a message that has the picture is kept with it');
await as(B, `select public.undo_concern(${c2})`);

console.log('Three people');
const p2 = await picture();
await as(A, raise(p2)); await as(B, raise(p2)); await as(B, raise(p2));
await as(K, raise(p2));
is(await state(p2) === 'shown', "two people, one of them twice, and a new account don't blur it for everyone", await state(p2));
is((await as(C, raise(p2)))[0].r.blurred && await out(p2) === 'blurred', 'the third does, visitors included');
const nU = await notes(U, 'concern_blurred');
is(nU.length === 1 && nU[0].payload.ref === p2 && /blurred while staff look/.test(nU[0].payload.body) && /Nothing is deleted/.test(nU[0].payload.body), 'whoever added it gets one calm note', nU);
is(![A, B, C, K].some((x) => JSON.stringify(nU).includes(x)) && !/reported|3 people/.test(JSON.stringify(nU)), '...that names nobody and not how');
is((await lines(p2)).at(-1).action === 'concern_blurred' && (await lines(p2)).at(-1).subject === '3 people raised a concern', 'logged', (await lines(p2)).at(-1));
is((await q(`select count(*) n from public.inbox where type = 'concern_new' and profile_id = '${M}' and payload ->> 'key' = '${p2}'`))[0].n == 1, 'staff hear once per picture, not four times');
const open2 = (await q(`select id, reporter_id from public.concerns where ref = '${p2}' and status = 'open' order by id`));
for (const c of open2.slice(1)) await as(c.reporter_id, `select public.undo_concern(${c.id})`);
is(await state(p2) === 'blurred', 'Undo by some keeps it blurred until staff look');
await as(open2[0].reporter_id, `select public.undo_concern(${open2[0].id})`);
is(await state(p2) === 'shown', 'Undo by everyone ends it');
await as(V, `select public.set_limit('concern_blur', null, '{"villager":2}')`);
await later();
const p3 = await picture();
await as(A, raise(p3));
is((await as(B, raise(p3)))[0].r.blurred, 'the count can be changed in Settings');
await as(V, `select public.set_limit('concern_blur', null, '{"villager":0}')`);
const p4 = await picture();
for (const x of [A, B, C]) await as(x, raise(p4));
is(await state(p4) === 'shown', '...and switched off');
await as(V, `select public.set_limit('concern_blur', null, '{"villager":"normal"}')`);

console.log('The full form');
await later();
const p5 = await picture();
const f1 = (await works(null, form({ ref: p5 }), 'a visitor sends it'))[0].r;
is(!f1.blurred && !(await out(p5)), '...and staff blur it: nobody checked who sent it');
const p5b = await picture(), f1b = (await works(B, form({ ref: p5b }), 'someone signed in sends it'))[0].r;
is(f1b.blurred && await out(p5b) === 'blurred', '...and the picture blurs at once');
const inRoom = async (who, cid, done = false) => (await as(who, `select * from public.staff_concerns(${done}) where id = ${cid}`))[0];
is((await inRoom(V, f1.id))?.contact_email === 'rita@studio.example' && (await inRoom(F, f1.id))?.kind === 'form', 'it waits in the Staff Room, with how to answer');
const seenByM = await inRoom(M, f1.id), seenByN = await inRoom(N, f1.id);
is(seenByM.can_act && seenByM.work === 'The key art' && !seenByM.contact_name && !seenByM.contact_email && !seenByM.statement, "the game's mod sees it without the name and email", seenByM);
is(!seenByN.can_act && !seenByN.work && !seenByN.contact_name, "another game's mod sees that there is one");
is((await as(null, form({ place: 'The map of Weave, and two more' })))[0].r.blurred === false, 'one that names no picture still arrives');
for (const [o, m, why] of [[{ ref: p5, name: ' ' }, 'a name', /your name/], [{ ref: p5, email: 'rita' }, 'an email', /email/], [{ ref: p5, work: '' }, 'the work', /which work/], [{}, 'where it shows', /where it shows/], [{ ref: p5, statement: '' }, 'the statement', /statement/], [{ ref: p5, device: null }, 'a device', /Reload/]]) await refused(null, form(o), `it needs ${m}`, why);
for (let i = 0; i < 3; i++) await as(null, form({ place: 'Page ' + i }));
await refused(null, form({ place: 'Page 6' }), 'a sixth from one device in a day', /5 forms today/);
const net = { 'cf-connecting-ip': '203.0.113.9' };
await later();
for (let i = 0; i < 20; i++) await as(null, form({ place: 'Spam', device: id((i % 10).toString()).replace(/^./, (i > 9 ? 'e' : 'd')) }), net);
try { await as(null, form({ place: 'Spam', device: id('f') }), net); is(false, 'a 21st from one address'); } catch (e) { is(/5 forms today/.test(e.message), 'a 21st from one address, whatever the device says', e.message); }
is(!JSON.stringify(await q(`select * from public.write_log`)).includes('203.0.113'), 'the address itself is never kept');
await works(null, form({ place: 'Elsewhere', device: id('f') }), 'someone else still can', { 'x-forwarded-for': '198.51.100.7, 10.0.0.1' });
await db.exec(`insert into public.write_log (who, kind) select '00000000-0000-0000-0000-000000000000', 'concern_form_blur' from generate_series(1, 30)`);
const p6 = await picture();
is((await as(D, form({ ref: p6 })))[0].r.blurred === false && (await q(`select count(*) n from public.concerns where ref = '${p6}'`))[0].n == 1, 'past 30 blurs a day a form still reaches staff, and they blur it');
await db.exec(`insert into public.write_log (who, kind) select '00000000-0000-0000-0000-000000000000', 'concern_unchecked' from generate_series(1, 50)`);
await refused(null, form({ place: 'Late', device: id('b') }), 'visitors can’t fill the table', /very busy/);
await works(D, form({ place: 'Late' }), '...and someone signed in still gets through');
await later();

console.log("A mod's Blur, and deciding");
const p7 = await picture(U, 'fw', 'chat-images');  // the bucket people can delete from
const blur = (ref) => `select public.blur_picture('${ref}') id`;
for (const who of [A, S]) await refused(who, blur(p7), `${name[who]} can't blur for everyone`, /Only a mod/);
await refused(null, blur(p7), 'nor a visitor');
await refused(N, blur(p7), "nor another game's mod", /isn't yours/);
const b7 = (await works(M, blur(p7), "the game's mod can"))[0].id;
is(await out(p7) === 'blurred' && (await lines(p7)).at(-1).actor === M && (await notes(U, 'concern_blurred'))[0].payload.ref === p7, '...logged, and whoever added it is told');
await refused(M, blur(p7), 'not twice', /already out of sight/);
for (const who of [A, U, S]) await refused(who, decide(b7, 'restore'), `${name[who]} can't decide`, /Only a mod/);
await refused(N, decide(b7, 'restore'), "nor another game's mod", /isn't yours/);
await refused(M, decide(b7, 'close'), 'a picture is not just closed', /Restore it/);
await refused(M, decide(b7, 'burn'), 'only the three', /Restore it/);
const file = (ref, held) => (held ? ['held-pictures', ref] : [ref.slice(0, ref.indexOf('/')), ref.slice(ref.indexOf('/') + 1)]);
const move = (ref, held) => { const [b, f] = file(ref, !held), [b2, f2] = file(ref, held); return `update storage.objects set bucket_id = '${b2}', name = '${f2}' where bucket_id = '${b}' and name = '${f}' returning id`; };
const drop = (ref) => { const [b, f] = file(ref); return `delete from storage.objects where bucket_id = '${b}' and name = '${f}' returning id`; };
is((await as(U, drop(p7))).length === 0 && (await as(M, drop(p7))).length === 0, 'while it’s looked at, nobody can delete the file, uploader and mod included');
await refused(M, move(p7, true), 'its file stays where it is while it’s blurred');
await works(M, decide(b7, 'remove', 'Asked by the studio'), 'Remove');
is(await out(p7) === 'removed' && (await lines(p7)).at(-1).action === 'concern_removed' && (await lines(p7)).at(-1).reason === 'Asked by the studio', '...logged with why');
is(/file is kept/.test((await notes(U, 'concern_decided'))[0].payload.body) && !JSON.stringify(await notes(U)).includes('studio'), '...and the note says the file is kept, not why staff did it');
for (const who of [A, U, N, S]) is((await as(who, move(p7, true))).length === 0, `${name[who]} can't move the file`);
is((await as(M, move(p7, true))).length === 1, "the game's mod moves the file out of reach");
is((await inRoom(M, b7, true))?.put_away && (await as(U, `select 1 from storage.objects where bucket_id = 'held-pictures'`)).length === 0, '...where only they see it');
is((await as(M, `delete from storage.objects where bucket_id = 'held-pictures' returning id`)).length === 0, '...and nobody deletes it');
is((await inRoom(M, b7)) === undefined, 'it no longer waits');
await works(V, decide(b7, 'restore'), 'an ArchMod changes that decision: Restore');
is(!(await out(p7)) && (await notes(U, 'concern_decided'))[0].payload.state === 'shown' && (await as(V, move(p7, false))).length === 1, '...it shows again, they’re told, and the file goes back');
await refused(V, decide(b7, 'restore'), 'the same twice', /already decided/);
is((await as(U, drop(p7))).length === 1, 'once it’s settled, whoever added it can delete it again');
await works(V, decide(f1.id, 'swap'), 'Swap for the placeholder');
is(await out(p5) === 'swapped' && (await lines(p5)).at(-1).action === 'concern_swapped', '...shows and is logged');
await works(M, decide(w1.id, 'close', 'Nothing wrong'), "a concern about an entry's words is closed");
is((await q(`select action from public.mod_log order by id desc limit 1`))[0].action === 'concern_closed', '...and logged');
await refused(M, decide(w1.id, 'close'), '...once', /already closed/);
await later();
const p8 = await picture();
for (const x of [A, B, C]) await as(x, raise(p8));
await as(M, decide((await q(`select id from public.concerns where ref = '${p8}' limit 1`))[0].id, 'restore'));
is((await q(`select count(*) n from public.concerns where ref = '${p8}' and status = 'closed'`))[0].n == 3 && await state(p8) === 'shown', 'one tap answers all three');
is((await as(A, `select * from public.my_concerns() where ref = '${p8}'`)).length === 1, "it stays blurred for those who raised it, until they undo");
for (const x of [A, B, C]) await as(x, raise(p8));
is(await state(p8) === 'shown', "the same three can't blur again what staff restored");

console.log('Staff and their own pictures');
const own = await picture(M), top = await picture(F, '_talk', 'chat-images');
const o1 = (await as(A, raise(own)))[0].r.id, o2 = (await as(A, raise(top)))[0].r.id;
is(!(await inRoom(M, o1)) && await told(own) === 'FV' && !(await as(M, `select * from public.staff_log()`)).some((l) => l.target === M), "a mod doesn't see a concern about their own picture, nor its lines in the log");
await refused(M, decide(o1, 'restore'), '...or decide it', /isn't yours/);
const f2 = await inRoom(F, o2);
is(f2?.can_act && !f2.reporter_id && !f2.reporter_name && await told(top) === 'FV', 'the Admin sees one about their own, without who raised it', f2);
is((await inRoom(V, o2)).reporter_id === A, '...which an ArchMod does see');
is((await as(V, `select * from public.staff_concerns() where id = ${o2}`))[0].place === 'a picture', 'in Village talk only ArchMods and the Admin');
is(!(await inRoom(M, o2)).can_act, '...decide');

console.log('Straight at the tables');
for (const who of [null, A, S, M]) {
  const w = who ? name[who] : 'a visitor';
  for (const t of ['concerns', 'concern_pictures', 'concern_salt']) await refused(who, `select * from public.${t}`, `${w} can't read ${t}`);
  await refused(who, `insert into public.concern_pictures (ref, state) values ('x', 'removed')`, `${w} can't add a picture`);
  await refused(who, `insert into public.concerns (kind) values ('quick')`, `${w} can't add a concern`);
  await refused(who, `update public.concern_pictures set state = 'shown'`, `${w} can't change one`);
  await refused(who, `delete from public.concerns`, `${w} can't delete one`);
  await refused(who, `select public.concern_set('${p2}', 'removed', null, null, null, 'x', null)`, `${w} can't reach the inner parts`);
}
for (const who of [A, S]) await refused(who, `select * from public.staff_concerns()`, `${name[who]} can't read the Staff Room's list`, /for moderators/);
await refused(null, `select * from public.staff_concerns()`, 'nor a visitor');
await later();
for (let i = 0; i < 20; i++) await as(D, raise(await picture()));
await refused(D, raise(await picture()), '21 quick ones in an hour', /20 concerns an hour/);
process.exit(process.exitCode ?? 0);
