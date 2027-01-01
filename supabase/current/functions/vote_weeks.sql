-- Last changed by 20261230300000_private_votes.sql
CREATE OR REPLACE FUNCTION public.vote_weeks(who uuid)
 RETURNS TABLE(week timestamp without time zone, votes bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select date_trunc('week', v.created_at at time zone 'UTC'), count(*) from public.draft_votes v where v.voter_id = who group by 1
$function$;
