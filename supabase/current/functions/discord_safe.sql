-- Last changed by 20261220100000_limits.sql
-- Before that: 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.discord_safe(t text, n integer DEFAULT 80)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select replace(
    regexp_replace(left(trim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), n),
                   '([\\*_~`|\[\]()<>#:-])', '\\\1', 'g'),
    '@', '@' || chr(8203))
$function$;
