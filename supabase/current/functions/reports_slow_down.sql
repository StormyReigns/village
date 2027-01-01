-- Last changed by 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.reports_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if auth.uid() is null then return new; end if;
  select count(*) into n from public.reports
  where reporter_id = new.reporter_id and created_at > now() - interval '1 hour';
  if n >= 20 then
    raise exception 'Slow down a little: 20 reports an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
