-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.level_of(who uuid, g text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when not exists (select 1 from public.profiles p where p.id = who) then null
    when exists (select 1 from public.profiles p where p.id = who and p.is_founder) then 'admin'
    when exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null) then 'archmod'
    when exists (select 1 from public.moderators m where m.profile_id = who and m.game_id = g and m.appointed_at is not null) then 'mod'
    when exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and (k.game_id is null or k.game_id = g)) then 'trusted'
    when exists (select 1 from public.counted_changes c where c.author_id = who) then 'builder'
    when public.is_new_account(who) then 'new'
    else 'villager' end
$function$;
