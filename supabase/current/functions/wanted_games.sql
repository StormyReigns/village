-- Last changed by 20261221100000_wanted_two_asks.sql
-- Before that: 20261221000000_game_asks.sql
CREATE OR REPLACE FUNCTION public.wanted_games(max_rows integer DEFAULT 5)
 RETURNS TABLE(name text, name_key text, asks integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select mode() within group (order by a.name) as name, a.name_key, count(*)::int as asks
  from public.game_asks a
  where a.game_id is null
  group by a.name_key
  having count(*) >= 2
  order by count(*) desc, min(a.created_at)
  limit least(greatest(coalesce(max_rows, 5), 1), 50)
$function$;
