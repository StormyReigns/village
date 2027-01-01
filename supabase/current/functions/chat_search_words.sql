-- Last changed by 20261231500000_search.sql
CREATE OR REPLACE FUNCTION public.chat_search_words(body text, hidden boolean, post boolean)
 RETURNS tsvector
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select to_tsvector('pg_catalog.simple', w.t) || to_tsvector('pg_catalog.english', w.t)
  from (select public.chat_search_plain(regexp_replace(
    case when not hidden then body when post then split_part(body, E'\n', 1) else '' end,
    '<[#@][^>\s]+>|https?://\S+', ' ', 'g')) as t) w
$function$;
