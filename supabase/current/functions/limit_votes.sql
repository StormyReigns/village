-- Last changed by 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.limit_votes(log_kind text, who uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l record;
begin
  l := public.limit_of('vote', who, null);
  if l.cap is null then return; end if;
  if not public.count_write(log_kind, who, l.cap, l.per) then perform public.limit_stop('vote', l.role, l.cap); end if;
end $function$;
