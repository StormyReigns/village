-- Last changed by 20270101000000_mod_team.sql
-- Before that: 20261205000000_staff_room.sql, 20261231100000_staff_village_wide.sql
CREATE OR REPLACE FUNCTION public.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.appointed_at is not null))
$function$;
