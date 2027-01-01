-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.tier_reasons(g text, b text, c uuid)
 RETURNS TABLE(id uuid, tier_key text, reason text, updated_at timestamp with time zone, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select tp.id, tp.tier_key, tp.reason, l.updated_at, l.profile_id = auth.uid()
  from public.tier_lists l
  join public.tier_placements tp on tp.list_id = l.id
  where l.game_id = g and l.block_key = b and l.kind = 'submitted' and tp.card_id = c and tp.reason is not null
  order by l.updated_at desc
  limit 30
$function$;
