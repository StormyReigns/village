-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.chat_mod_calls()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;  -- the SQL Editor and seeds
  if (select count(distinct m.arr[1]) from regexp_matches(new.body, '<@(archmods|mods:[a-z0-9-]{1,64})>', 'g') as m(arr)) > 3 then
    raise exception 'Tag 3 groups of mods at most in one message.' using errcode = 'P0001';
  end if;
  if not public.is_staff() and not public.count_write('mod_call', auth.uid(), 10, interval '1 hour') then
    raise exception 'You''ve tagged the mods 10 times this hour. To point out a message, use Report in its menu.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
