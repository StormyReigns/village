-- Last changed by 20261130000000_games_in_db.sql
CREATE OR REPLACE FUNCTION public.game_paths_ok(p jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and char_length(coalesce(p ->> 'question', '')) between 1 and 120
    and jsonb_typeof(p -> 'options') = 'array'
    and jsonb_array_length(p -> 'options') between 2 and 8
    and not exists (
      select 1 from jsonb_array_elements(p -> 'options') o
      where jsonb_typeof(o) <> 'object'
         or coalesce(o ->> 'key', '') !~ '^[a-z0-9-]{1,30}$'
         or char_length(coalesce(o ->> 'label', '')) not between 1 and 40
         or char_length(coalesce(o ->> 'note', '')) > 80))
$function$;
