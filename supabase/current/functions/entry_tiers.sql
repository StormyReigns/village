-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.entry_tiers(c uuid)
 RETURNS TABLE(game_id text, block_key text, page_key text, title text, tier_setup jsonb, tier_key text, lists integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select gb.game_id, gb.block_key, gb.page_key, coalesce(gb.title, gb.block_key), gb.tier_setup, tp.tier_key, count(tp.id)::int
  from public.cards card
  join public.game_blocks gb on gb.game_id = card.game_id and gb.type = 'tierlist' and gb.tier_setup->>'ranks' = card.block_key
  left join public.tier_lists l on l.game_id = gb.game_id and l.block_key = gb.block_key and l.kind = 'submitted'
  left join public.tier_placements tp on tp.list_id = l.id and tp.card_id = card.id
  where card.id = c
  group by gb.game_id, gb.block_key, gb.page_key, gb.title, gb.tier_setup, tp.tier_key
$function$;
