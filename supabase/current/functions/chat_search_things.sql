-- Last changed by 20270111000000_walkthroughs.sql
-- Before that: 20261231500000_search.sql
CREATE OR REPLACE FUNCTION public.chat_search_things(body text, hidden boolean)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select case when hidden or position('<#' in body) = 0 then '{}'::text[] else coalesce(
    (select array_agg(distinct m[1] || '|' || split_part(m[2], '~', 1))
     from regexp_matches(body, '<#([a-z0-9-]+):((?:card|draft|block|entry):[^>\s]+)>', 'g') m), '{}') end
$function$;
