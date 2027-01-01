-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.staff_team()
 RETURNS TABLE(profile_id uuid, name text, username text, game_id text, role text, since timestamp with time zone, by_name text, can_remove boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select p.id, coalesce(nullif(p.display_name, ''), p.username), p.username, t.game_id, t.role, t.since,
         coalesce(nullif(b.display_name, ''), b.username), t.role <> 'admin' and public.may_appoint(t.game_id)
  from (select f.id as who, null::text as game_id, 'admin' as role, f.created_at as since, null::uuid as by_id from public.profiles f where f.is_founder
        union all
        select m.profile_id, m.game_id, case when m.game_id is null then 'archmod' when m.appointed_at is not null then 'mod' else 'starter' end,
               coalesce(m.appointed_at, m.created_at), m.appointed_by
        from public.moderators m
        where m.game_id is not null or not exists (select 1 from public.profiles f where f.id = m.profile_id and f.is_founder)) t
  join public.profiles p on p.id = t.who left join public.profiles b on b.id = t.by_id
  order by array_position(array['admin', 'archmod', 'mod', 'starter'], t.role), t.game_id, t.since;
end $function$;
