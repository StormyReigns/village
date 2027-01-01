-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.tier_tallies(g text, b text)
 RETURNS TABLE(card_id uuid, tier_key text, lists integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select tp.card_id, tp.tier_key, count(*)::int
  from public.tier_lists l
  join public.tier_placements tp on tp.list_id = l.id
  where l.game_id = g and l.block_key = b and l.kind = 'submitted'
  group by tp.card_id, tp.tier_key
$function$;
