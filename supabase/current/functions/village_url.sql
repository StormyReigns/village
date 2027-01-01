-- Last changed by 20261220100000_limits.sql
-- Before that: 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.village_url()
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select 'https://village-tawny-beta.vercel.app' $function$;
