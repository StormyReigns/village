-- Last changed by 20261201000000_start_game.sql
CREATE OR REPLACE FUNCTION public.game_name_key(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', '', 'g')
$function$;
