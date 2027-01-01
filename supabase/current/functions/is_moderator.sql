-- Last changed by 20261020000000_init.sql
CREATE OR REPLACE FUNCTION public.is_moderator(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.moderators m
                 where m.profile_id = auth.uid() and (m.game_id is null or m.game_id = g))
$function$;
