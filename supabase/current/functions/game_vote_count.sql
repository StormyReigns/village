-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20261230300000_private_votes.sql
CREATE OR REPLACE FUNCTION public.game_vote_count(g text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when auth.uid() is null or public.counts_as_voter(auth.uid())
                or exists (select 1 from public.game_votes v where v.game_id = g and v.voter_id = auth.uid()) then l.counted
              else least(l.counted, 3) end
  from public.launch_votes(g) l
$function$;
