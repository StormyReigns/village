-- Last changed by 20261130000000_games_in_db.sql
CREATE OR REPLACE FUNCTION public.game_moves_ok(m jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select m is null or (
    jsonb_typeof(m) = 'object'
    and (select count(*) from jsonb_each(m)) <= 20
    and not exists (select 1 from jsonb_each(m) e where e.key !~ '^[a-z0-9-]{1,48}$' or jsonb_typeof(e.value) <> 'string' or e.value #>> '{}' !~ '^[a-z0-9-]{1,48}$'))
$function$;
