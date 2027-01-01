-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.may_know_flag(f flags)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and public.flag_about(f) is distinct from auth.uid()
    and (not public.serious_reason(f.reason) or public.runs_village(auth.uid()))
$function$;
