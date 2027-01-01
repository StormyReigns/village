-- Last changed by 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.count_write(k text, me uuid, cap integer, per interval)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  delete from public.write_log w where w.who = me and w.kind = k and w.at < now() - per;
  select count(*) into n from public.write_log w where w.who = me and w.kind = k;
  if n >= cap then return false; end if;
  insert into public.write_log (who, kind) values (me, k);
  return true;
end $function$;
