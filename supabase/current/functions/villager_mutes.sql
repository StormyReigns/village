-- Last changed by 20261230100000_mutes.sql
CREATE OR REPLACE FUNCTION public.villager_mutes(who uuid)
 RETURNS TABLE(id bigint, game_id text, until timestamp with time zone, reason text, at timestamp with time zone, by_name text, can_lift boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.id, x.game_id, x.until, x.reason, x.created_at,
         case when who <> auth.uid() then coalesce(nullif(p.display_name, ''), p.username) end,
         who <> auth.uid() and (not x.by_village or public.runs_village(auth.uid()))
  from public.mutes x left join public.profiles p on p.id = x.muted_by
  where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
    and (who = auth.uid() or public.can_handle_report(x.game_id))
  order by x.created_at desc
$function$;
