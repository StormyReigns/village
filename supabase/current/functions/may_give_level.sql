-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.may_give_level(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or (g is not null and exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null)))
$function$;
