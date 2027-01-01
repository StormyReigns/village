-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.mod_group(g text, but uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with own as (select m.profile_id as id from public.moderators m where g is not null and m.game_id = g and m.profile_id is distinct from but)
  select id from own
  union
  select p.id from public.profiles p where not exists (select 1 from own) and p.id is distinct from but
    and (p.is_founder or exists (select 1 from public.moderators m where m.profile_id = p.id and m.game_id is null))
$function$;
