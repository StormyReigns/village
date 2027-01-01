-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.is_new_in(who uuid, g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_new_account(who)
    and not exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and k.game_id = g)
$function$;
