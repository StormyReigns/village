-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.holding_reason(why text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select coalesce(why in ('child', 'private'), false) $function$;
