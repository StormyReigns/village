-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.withdraw_tier_list(g text, b text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.tier_lists where game_id = g and block_key = b and profile_id = auth.uid() and kind = 'submitted'
$function$;
