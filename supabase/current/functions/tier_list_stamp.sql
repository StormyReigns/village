-- Last changed by 20261212120000_tier_list_stamp.sql
CREATE OR REPLACE FUNCTION public.tier_list_stamp(g text, b text)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select max(l.updated_at) from public.tier_lists l
  where l.game_id = g and l.block_key = b and l.kind = 'submitted'
$function$;
