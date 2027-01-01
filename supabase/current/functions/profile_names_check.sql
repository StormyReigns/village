-- Last changed by 20270124000000_one_name_each.sql
-- Before that: 20261230200000_account_checks.sql
CREATE OR REPLACE FUNCTION public.profile_names_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- signing up (handle_new_user picks the name) and the SQL Editor
  if new.display_name is distinct from old.display_name then
    new.display_name := public.tidy_name(new.display_name);
    if new.display_name is null or char_length(new.display_name) > 40 then
      raise exception 'Your name needs 1 to 40 characters.' using errcode = 'P0001';
    end if;
  end if;
  if (new.display_name, new.username) is not distinct from (old.display_name, old.username) then return new; end if;
  if new.display_name is distinct from old.display_name and public.name_key(new.display_name) = '' then
    raise exception 'Your name needs at least one letter or number.' using errcode = 'P0001';
  end if;
  if not public.runs_village(me) and (
       (new.display_name is distinct from old.display_name and public.staff_like_name(new.display_name, me))
    or (new.username is distinct from old.username and public.staff_like_name(new.username, me))) then
    raise exception 'That name could pass for the people who run the village. Try another.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('profile_names'));  -- one at a time, so two people can't take the same name at once
  if new.display_name is distinct from old.display_name and public.name_taken(new.display_name, new.id) then
    raise exception 'Another villager goes by that name. Add something to make it yours.' using errcode = 'P0001';
  end if;
  if new.username is distinct from old.username and public.name_taken(new.username, new.id, false) then
    raise exception 'Another villager goes by that username as their name. Try another.' using errcode = 'P0001';
  end if;
  if not public.count_write('name', me, 10, interval '7 days') then
    raise exception 'Slow down a little: 10 name changes a week at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
