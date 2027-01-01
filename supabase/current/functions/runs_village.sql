-- Last changed by 20261230000000_moderator_limits.sql
CREATE OR REPLACE FUNCTION public.runs_village(who uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null)
      or exists (select 1 from public.profiles p where p.id = who and p.is_founder)
$function$;
