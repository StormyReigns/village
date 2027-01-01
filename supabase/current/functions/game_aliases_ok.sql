-- Last changed by 20261212100000_game_aliases.sql
CREATE OR REPLACE FUNCTION public.game_aliases_ok(a text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(cardinality(a), 0) <= 12
    and not exists (select 1 from unnest(a) x where x is null or char_length(x) not between 1 and 40 or x <> lower(x))
$function$;
