-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.may_close_flag(f flags)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.may_close_report(f.game_id) and public.may_know_flag(f)
$function$;
