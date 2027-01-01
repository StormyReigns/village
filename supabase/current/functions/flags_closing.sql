-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.flags_closing()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or public.may_close_flag(old) then
    if old.status = 'open' and new.status <> 'open' then new.handled_at := now();
    elsif auth.uid() is not null then new.handled_at := old.handled_at; end if;
    return new;
  end if;
  return null;  -- this report stays as it was; whatever closed it carries on
end $function$;
