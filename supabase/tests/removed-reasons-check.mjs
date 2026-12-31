// Checks 20261229000000_tier_removed_reasons.sql, starting from what was live on 2026-12-24 (no table, two older functions):
// a reason a moderator took down can't come back or stay up elsewhere, new words still save, and nobody but a moderator of
// that game can take one down or touch the list of removed words.
// Usage: node supabase/tests/removed-reasons-check.mjs supabase/migrations
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const db = new PGlite(), dir = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), mine = files.find((f) => f.includes('_tier_removed_reasons'));
const is = (good, m, got) => { if (good) console.log('  ok   ' + m); else { console.log('  FAIL ' + m + (got === undefined ? '' : ': ' + JSON.stringify(got))); process.exitCode = 1; } };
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
const run = async (f) => { try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { console.log(`MIGRATION ERROR in ${f}: ${e.message}`); process.exit(1); } };
for (const f of files.filter((f) => f < mine)) await run(f);
// The two functions as they were live, read from the database on 2026-12-24.
await db.exec(`
  drop table public.tier_removed_reasons;
  create or replace function public.remove_tier_reason(p uuid) returns void language plpgsql security definer set search_path = public as $$
  declare g text;
  begin
    select l.game_id into g from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.id = p;
    if g is null then raise exception 'That reason isn''t here.' using errcode = 'P0001'; end if;
    if not public.is_moderator(g) then raise exception 'Only a moderator can take it down.' using errcode = 'P0001'; end if;
    update public.tier_placements set removed_reason = coalesce(reason, removed_reason), reason = null where id = p;
    update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now() where tier_placement_id = p and status = 'open';
  end $$;
  create or replace function public.tier_write(list uuid, pieces jsonb) returns void language plpgsql security definer set search_path = public as $$
  begin
    delete from public.tier_placements tp where tp.list_id = list
      and not exists (select 1 from jsonb_array_elements(pieces) p where (p->>'card')::uuid = tp.card_id);
    insert into public.tier_placements (list_id, card_id, tier_key, position, reason)
    select list, (p->>'card')::uuid, p->>'tier', (o - 1)::int, nullif(btrim(p->>'reason'), '')
    from jsonb_array_elements(pieces) with ordinality as x(p, o)
    on conflict (list_id, card_id) do update
      set tier_key = excluded.tier_key, position = excluded.position,
          reason = case when excluded.reason is not distinct from tier_placements.removed_reason then null else excluded.reason end;
  end $$;
`);

// A and B play; M moderates 'fw'; S starts a game of their own (and so moderates only that).
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, M, S] = [1, 2, 3, 4].map(id), [ONE, TWO] = ['a', 'b'].map(id);
const q = async (text) => (await db.query(text)).rows;
// This database counts time in thousandths of a second (the live one in millionths): two saves in one would share their key, so each step waits for the next.
const nextMoment = () => { const t = Date.now(); while (Date.now() === t); };
const as = (who, text) => db.transaction(async (tx) => {
  nextMoment();
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${who ?? ''}', true);`);
  return (await tx.query(text)).rows;
});
const refused = async (who, text, m, why = /permission denied/) => { try { await as(who, text); is(false, m + ' (it went through)'); } catch (e) { is(why.test(e.message), m, e.message); } };
await db.exec(`
  insert into auth.users (id) values ${[A, B, M, S].map((x) => `('${x}')`)};
  insert into public.games (id, title, status, preset) values ('fw', 'Fortune''s Weave', 'live', 'tactics-rpg');
  insert into public.moderators (profile_id, game_id) values ('${M}', 'fw');
  insert into public.app_pages (game_id, page_key, title, short, position) values ('fw', 'people', 'People', 'People', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position) values ('fw', 'units', 'people', 'characters', 'Units', 0);
  insert into public.game_blocks (game_id, block_key, page_key, type, title, position, tier_setup) values ('fw', 'tiers', 'people', 'tierlist', 'Unit tiers', 1,
    '{"ranks":"units","tiers":[{"key":"s","label":"S"},{"key":"a","label":"A"}]}');
  insert into public.cards (id, game_id, block_key, slug) values ('${ONE}', 'fw', 'units', 'roca'), ('${TWO}', 'fw', 'units', 'cai');
`);
await as(S, `select public.start_game('Hollow Spire', 'Spire', 'PC', '2027-02-01'::date, 'Metroidvania', 'fantasy')`);
const save = (who, reason, list, card = ONE) => as(who, `select public.save_tier_list('fw', 'tiers', '${JSON.stringify([{ card, tier: 's', reason }, { card: card === ONE ? TWO : ONE, tier: 'a' }])}'::jsonb${list ? `, '${list}'` : ''})`);
const submit = (who) => as(who, `select public.submit_tier_list('fw', 'tiers')`), withdraw = (who) => as(who, `select public.withdraw_tier_list('fw', 'tiers')`);
const at = async (who, kind, card = ONE) => (await q(`select tp.id, tp.reason from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where l.profile_id = '${who}' and l.kind = '${kind}' and tp.card_id = '${card}'`))[0];

// Before: the gap is real, and a removal made the old way is waiting
await save(A, 'Rude old words'); await submit(A);
await as(M, `select public.remove_tier_reason('${(await at(A, 'submitted')).id}')`);
is((await at(A, 'main')).reason === 'Rude old words', 'before: the words stay on the main list');
await withdraw(A); await submit(A);
is((await at(A, 'submitted')).reason === 'Rude old words', 'before: withdrawing and submitting brings them back');
await as(M, `select public.remove_tier_reason('${(await at(A, 'submitted')).id}')`);

await run(mine); await run(mine);
const readout = (await q(readFileSync(join(dir, mine), 'utf8').split('-- 3. Readout')[1].replace(/^[^\n]*\n/, '')))[0];
is(Object.values(readout).every((v) => v === true), 'it runs twice, and its readout says true on every line', readout);
for (const f of files.filter((f) => f > mine)) await run(f);
await db.exec(`update public.moderators set appointed_at = now() where profile_id = '${M}'`);  // a report closes for the mods chosen for a game (20270121000000)

// After
await withdraw(A); await submit(A);
is((await at(A, 'submitted')).reason === null, 'words removed before it cannot come back by submitting again');
const list = (await as(A, `select public.create_unique_tier_list('fw', 'tiers', 'Mine') as id`))[0].id;
await save(A, 'Fresh rude words'); await save(A, 'Fresh rude words', list); await submit(A); await save(B, 'Fresh rude words'); await submit(B);
await as(B, `insert into public.flags (tier_placement_id, reason, reporter_id) values ('${(await at(A, 'submitted')).id}', 'rude', '${B}')`);
const target = (await at(A, 'submitted')).id, take = `select public.remove_tier_reason('${target}')`;
await refused(null, take, 'a visitor cannot take a reason down');
await refused(B, take, 'a stranger cannot take a reason down', /Only a moderator/);
await refused(S, take, 'a new game starter cannot take one down in another game', /Only a moderator/);
is((await at(A, 'submitted')).reason === 'Fresh rude words', 'after those tries it is still there');
await as(M, take);
is([(await at(A, 'submitted')).reason, (await at(A, 'main')).reason, (await at(A, 'unique')).reason].every((r) => r === null), 'a moderator takes it down from every list of that player at once');
is((await at(A, 'main')) && (await at(A, 'submitted')).id === target, 'the entry stays placed');
is((await at(B, 'submitted')).reason === 'Fresh rude words', "someone else's same words are theirs, untouched");
is((await q(`select status from public.flags where tier_placement_id = '${target}'`))[0].status === 'resolved', 'its report closes');
await save(A, 'Fresh rude words'); await save(A, '  Fresh rude words ', list); await withdraw(A); await submit(A);
is([(await at(A, 'submitted')).reason, (await at(A, 'main')).reason, (await at(A, 'unique')).reason].every((r) => r === null), 'saving, withdrawing and submitting do not bring it back');
await as(A, `select public.save_tier_list('fw', 'tiers', '[{"card":"${TWO}","tier":"a"}]'::jsonb)`); await save(A, 'Fresh rude words');
is((await at(A, 'main')).reason === null, 'nor does taking the entry off and putting it back');
await save(A, 'Fresh rude words', undefined, TWO);
is((await at(A, 'main', TWO)).reason === 'Fresh rude words', 'the words are only held back for that entry');
await save(A, 'Fast, and hits hard'); await submit(A);
is((await at(A, 'submitted')).reason === 'Fast, and hits hard', 'new words still save and submit');

// The list of removed words, straight at the table
for (const [name, who] of [['a visitor', null], ['a stranger', B], ['a new game starter', S], ['the player', A], ['a moderator', M]]) {
  await refused(who, `select * from public.tier_removed_reasons`, `${name} cannot read the removed words`);
  await refused(who, `delete from public.tier_removed_reasons`, `${name} cannot clear them`);
  await refused(who, `insert into public.tier_removed_reasons (profile_id, card_id, reason) values ('${B}', '${ONE}', 'Fresh rude words')`, `${name} cannot add to them`);
  await refused(who, `select public.tier_write('${list}', '[]'::jsonb)`, `${name} cannot call the inner step`);
}
