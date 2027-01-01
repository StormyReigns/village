-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20261230200000_account_checks.sql, 20270124000000_one_name_each.sql
CREATE OR REPLACE FUNCTION public.profile_names_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); kept timestamptz;
begin
  if me is null then return new; end if;  -- signing up (handle_new_user picks the name) and the SQL Editor
  if new.display_name is distinct from old.display_name then
    new.display_name := public.tidy_name(new.display_name);
    if new.display_name is null or char_length(new.display_name) > 40 then
      raise exception 'Your name needs 1 to 40 characters.' using errcode = 'P0001';
    end if;
  end if;
  if (new.display_name, new.username) is not distinct from (old.display_name, old.username) then return new; end if;
  if me = new.id then
    select max(w.at) into kept from public.write_log w where w.who = me and w.at > now() - interval '7 days'
      and ((w.kind = 'locked_name' and new.display_name is distinct from old.display_name) or (w.kind = 'locked_username' and new.username is distinct from old.username));
    if kept is not null then
      raise exception 'The Village Staff reset this one. You can pick another from %.', to_char((kept + interval '7 days') at time zone 'UTC', 'FMDD Mon, HH24:MI') || ' UTC' using errcode = 'P0001';
    end if;
  end if;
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
  if me = new.id and not public.count_write('name', me, 10, interval '7 days') then
    raise exception 'Slow down a little: 10 name changes a week at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
