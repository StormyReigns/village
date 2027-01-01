-- Last changed by 20261227000000_reports_reach_staff.sql
CREATE OR REPLACE FUNCTION public.can_handle_report(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and (public.is_moderator(g)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder))
$function$;
