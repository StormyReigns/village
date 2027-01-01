-- Last changed by 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.draft_views_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if auth.uid() is null then return new; end if;
  new.day := current_date;
  select count(*) into n from public.draft_views
  where viewer_key = new.viewer_key and day = new.day;
  if n >= 1000 then return null; end if;
  return new;
end $function$;
