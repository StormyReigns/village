-- Last changed by 20261212000000_rewards.sql
-- Before that: 20261122000000_page_block_drafts.sql
CREATE OR REPLACE FUNCTION public.key_from(name text, fallback text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when length(k) < 2 then fallback
              when fallback = 'new-page' and k = 'credits' then 'credits-page'
              else k end
  from (select left(trim(both '-' from regexp_replace(lower(coalesce(name, '')), '[^a-z0-9]+', '-', 'g')), 40) as k) s
$function$;
