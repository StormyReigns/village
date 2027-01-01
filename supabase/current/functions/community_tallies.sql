-- Last changed by 20261111120000_communities.sql
CREATE OR REPLACE FUNCTION public.community_tallies(g text)
 RETURNS TABLE(community_id uuid, ups integer, downs integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.id,
         count(v.value) filter (where v.value = 1)::int,
         count(v.value) filter (where v.value = -1)::int
  from public.communities c
  left join public.community_votes v on v.community_id = c.id
  where c.game_id = g and c.status = 'live'
  group by c.id
$function$;
