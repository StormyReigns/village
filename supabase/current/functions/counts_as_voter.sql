-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.counts_as_voter(who uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select who is not null and exists (select 1 from public.counting_voters(who))
$function$;
