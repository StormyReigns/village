-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.counting_voters(who uuid DEFAULT NULL::uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.author_id from public.counted_changes c where who is null or c.author_id = who
  union select m.profile_id from public.moderators m where (m.game_id is null or m.appointed_at is not null) and (who is null or m.profile_id = who)
  union select p.id from public.profiles p where p.is_founder and (who is null or p.id = who)
$function$;
