-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.tier_slow_down(me uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare recent int;
begin
  select count(*) into recent from public.tier_list_saves where profile_id = me and saved_at > now() - interval '1 hour';
  if recent >= 600 then raise exception 'Slow down a little: your list will save in a while.' using errcode = 'P0001'; end if;
  delete from public.tier_list_saves where profile_id = me and saved_at < now() - interval '1 hour';
  insert into public.tier_list_saves (profile_id) values (me);
end $function$;
