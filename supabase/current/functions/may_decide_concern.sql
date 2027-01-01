-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.may_decide_concern(g text, p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null
    and (public.runs_village(auth.uid()) or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null))
    and (p_owner is distinct from auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder))
$function$;
