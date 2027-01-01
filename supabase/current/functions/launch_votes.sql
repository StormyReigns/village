-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.launch_votes(g text)
 RETURNS TABLE(votes integer, counted integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int, (count(*) filter (where public.counts_as_voter(v.voter_id)))::int from public.game_votes v where v.game_id = g
$function$;
