-- Last changed by 20270118000000_my_play_links.sql
-- Before that: 20261226000000_seed_content.sql
CREATE OR REPLACE FUNCTION public.is_seed(who uuid)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select who >= '5eed0000-0000-4000-8000-000000000000'::uuid and who <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid
$function$;
