-- Last changed by 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.may_close_report(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null))
$function$;
