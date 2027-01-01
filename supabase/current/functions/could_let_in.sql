-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.could_let_in(who uuid, g text, at_time timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.profiles p where p.id = who and p.is_founder)
    or exists (select 1 from public.moderators m where m.profile_id = who
               and (m.game_id is null or (m.game_id = g and m.appointed_at is not null)) and coalesce(m.appointed_at, m.created_at) <= at_time)
    or exists (select 1 from public.mod_log a where a.target = who and a.at <= at_time
               and (a.action = 'archmod_added' or (a.action = 'mod_added' and a.game_id = g))
               and not exists (select 1 from public.mod_log r where r.target = who and r.at <= at_time and r.id > a.id
                               and r.action = case a.action when 'mod_added' then 'mod_removed' else 'archmod_removed' end
                               and r.game_id is not distinct from a.game_id))
$function$;
