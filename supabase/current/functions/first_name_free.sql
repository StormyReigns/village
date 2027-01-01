-- Last changed by 20270124000000_one_name_each.sql
CREATE OR REPLACE FUNCTION public.first_name_free(t text, who uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare nm text := btrim(left(public.tidy_name(t), 40)); tried text := nm;
begin
  if nm is null or public.name_key(nm) = '' then return null; end if;
  -- A staff word is one whatever its number, so none would do.
  if public.staff_like_name(nm || ' 7777777', who) then return null; end if;
  perform pg_advisory_xact_lock(hashtext('profile_names'));
  for n in 2..1000 loop
    if not public.name_taken(tried, who) and not public.staff_like_name(tried, who) then return tried; end if;
    tried := btrim(left(nm, 36)) || ' ' || n;
  end loop;
  raise warning 'No free name for a new villager after 998 numbers.';
  return null;
end $function$;
