-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.chat_hold_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.held_at := null;
  return new;
end $function$;
