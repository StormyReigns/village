-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.serious_reason(why text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select coalesce(why in ('threat', 'self_harm', 'child', 'private'), false) $function$;
