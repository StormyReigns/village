-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.tier_list_count(g text, b text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.tier_lists l
  where l.game_id = g and l.block_key = b and l.kind = 'submitted'
    and exists (select 1 from public.tier_placements tp where tp.list_id = l.id)
$function$;
