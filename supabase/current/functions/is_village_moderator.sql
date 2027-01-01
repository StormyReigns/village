-- Last changed by 20261203000000_game_launch.sql
CREATE OR REPLACE FUNCTION public.is_village_moderator()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id is null)
$function$;
