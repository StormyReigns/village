-- Last changed by 20261221000000_game_asks.sql
CREATE OR REPLACE FUNCTION public.wanted_count(game_name text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.game_asks a
  where a.game_id is null and a.name_key = public.game_name_key(game_name)
$function$;
