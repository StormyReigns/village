-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20261230300000_private_votes.sql
CREATE OR REPLACE FUNCTION public.draft_vote_counts()
 RETURNS TABLE(draft_id uuid, ups bigint, downs bigint, counted_ups bigint, counted_downs bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.draft_id, count(*) filter (where v.value = 1), count(*) filter (where v.value = -1),
         count(c.id) filter (where v.value = 1), count(c.id) filter (where v.value = -1)
  from public.draft_votes v left join (select x as id from public.counting_voters() x) c on c.id = v.voter_id group by v.draft_id
$function$;
