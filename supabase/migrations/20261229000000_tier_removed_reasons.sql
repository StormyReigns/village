-- Taken-down tier list reasons stay down (2026-12-24; docs/blocks/tier-lists.md, "Reports"). Safe to run twice.
-- Run after 20261228000000_database_speed.sql, in the SQL Editor as usual. The site works before and after it.
--
-- The live database had an earlier version of 20261109120000_tier_lists_submit.sql: no tier_removed_reasons table, and an older
-- remove_tier_reason and tier_write. A reason a moderator took down was remembered only on that one row, so it could come
-- back by withdrawing and submitting again, by taking the entry off and putting it back, or on another list, and it stayed
-- visible on the player's other lists. This adds that file's table and its two functions, and nothing else.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.tier_write(uuid, jsonb)') is null or to_regprocedure('public.remove_tier_reason(uuid)') is null
     or not exists (select 1 from pg_constraint where conrelid = 'public.tier_list_saves'::regclass and contype = 'p') then
    raise exception 'Run 20261228000000_database_speed.sql and everything before it first.';
  end if;
end $$;

-- 1. The words, per player and entry ------------------------------------------------------------------------------------
-- Written only by the two functions below; no rules and no grants, so nobody reads or writes it from the site.
create table if not exists public.tier_removed_reasons (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  card_id    uuid not null references public.cards (id) on delete cascade,
  reason     text not null,
  removed_at timestamptz not null default now(),
  primary key (profile_id, card_id, reason)
);
alter table public.tier_removed_reasons enable row level security;
revoke all on public.tier_removed_reasons from public, anon, authenticated;
create index if not exists tier_removed_reasons_card_id_fk_idx on public.tier_removed_reasons (card_id);

-- Removals made before this table (kept on the placement row) move into it.
insert into public.tier_removed_reasons (profile_id, card_id, reason)
select l.profile_id, tp.card_id, btrim(tp.removed_reason)
from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id
where tp.removed_reason is not null
on conflict do nothing;

-- 2. The two functions ------------------------------------------------------------------------------------------------
-- Taking a reason down: a moderator of its game. The words are remembered for that player and
-- piece; the placement stays, so the list still counts; its reports close.
create or replace function public.remove_tier_reason(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g text; owner uuid; card uuid; words text;
begin
  select l.game_id, l.profile_id, tp.card_id, tp.reason into g, owner, card, words
  from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.id = p;
  if g is null then raise exception 'That reason isn''t here.' using errcode = 'P0001'; end if;
  if not public.is_moderator(g) then raise exception 'Only a moderator can take it down.' using errcode = 'P0001'; end if;
  if words is not null then
    insert into public.tier_removed_reasons (profile_id, card_id, reason) values (owner, card, btrim(words)) on conflict do nothing;
    -- Gone everywhere for that player and piece at once (this row included), so a shared list's
    -- link stops showing the words before the player next saves.
    update public.tier_placements tp set removed_reason = coalesce(tp.reason, tp.removed_reason), reason = null
    from public.tier_lists l
    where tp.list_id = l.id and l.profile_id = owner and tp.card_id = card and btrim(tp.reason) = btrim(words);
  end if;
  update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where tier_placement_id = p and status = 'open';
end $$;
revoke execute on function public.remove_tier_reason(uuid) from public, anon;
grant execute on function public.remove_tier_reason(uuid) to authenticated;

-- Writes a list's placements, keeping the rows (and their ids, which reports point at) for pieces
-- still on it. Words a moderator took down from this player for a piece are dropped, on new rows
-- and changed ones alike.
create or replace function public.tier_write(list uuid, pieces jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select profile_id into owner from public.tier_lists where id = list;
  delete from public.tier_placements tp where tp.list_id = list
    and not exists (select 1 from jsonb_array_elements(pieces) p where (p->>'card')::uuid = tp.card_id);
  insert into public.tier_placements (list_id, card_id, tier_key, position, reason)
  select list, (p->>'card')::uuid, p->>'tier', (o - 1)::int,
         case when exists (select 1 from public.tier_removed_reasons r
                           where r.profile_id = owner and r.card_id = (p->>'card')::uuid and r.reason = btrim(p->>'reason'))
              then null else nullif(btrim(p->>'reason'), '') end
  from jsonb_array_elements(pieces) with ordinality as x(p, o)
  on conflict (list_id, card_id) do update
    set tier_key = excluded.tier_key, position = excluded.position, reason = excluded.reason;
end $$;
revoke execute on function public.tier_write(uuid, jsonb) from public, anon, authenticated;

-- 3. Readout (every column should say true) ------------------------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.tier_removed_reasons'::regclass)
    and not has_table_privilege('anon', 'public.tier_removed_reasons', 'select, insert, update, delete')
    and not has_table_privilege('authenticated', 'public.tier_removed_reasons', 'select, insert, update, delete')          as the_words_are_private,
  (select count(*) = 2 from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
    and proname in ('remove_tier_reason', 'tier_write') and prosrc ~ 'tier_removed_reasons')                               as both_functions_use_them,
  has_function_privilege('authenticated', 'public.remove_tier_reason(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.remove_tier_reason(uuid)', 'execute')                                   as only_signed_in_can_ask,
  not has_function_privilege('authenticated', 'public.tier_write(uuid, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.tier_write(uuid, jsonb)', 'execute')                                    as the_inner_step_is_private,
  not exists (select 1 from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.removed_reason is not null
    and not exists (select 1 from public.tier_removed_reasons r where r.profile_id = l.profile_id and r.card_id = tp.card_id
      and r.reason = btrim(tp.removed_reason)))                                                                            as earlier_removals_kept;
