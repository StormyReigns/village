-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.staff_bans()
 RETURNS TABLE(id bigint, at timestamp with time zone, who uuid, who_name text, game_id text, reason text, until timestamp with time zone, in_force boolean, lifted_at timestamp with time zone, by_name text, earlier integer, can_review boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select x.id, x.created_at, x.profile_id, coalesce(nullif(p.display_name, ''), p.username), x.game_id, x.reason, x.until,
         x.lifted_at is null and x.until > now(), x.lifted_at, coalesce(nullif(b.display_name, ''), b.username),
         (select count(*)::int from public.mutes e where e.profile_id = x.profile_id and e.id < x.id), public.runs_village(auth.uid())
  from public.mutes x join public.profiles p on p.id = x.profile_id left join public.profiles b on b.id = x.muted_by
  where x.review = 'open' and x.profile_id <> auth.uid() order by x.created_at desc limit 200;
end $function$;
