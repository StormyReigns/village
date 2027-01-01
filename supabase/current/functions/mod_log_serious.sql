-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.mod_log_serious()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.serious := exists (select 1 from public.flags f where f.id = new.flag_id and public.serious_reason(f.reason));
  return new;
end $function$;
