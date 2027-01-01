-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20261230000000_moderator_limits.sql
CREATE OR REPLACE FUNCTION public.chat_guard_removal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- the SQL Editor
  if new.held_at is distinct from old.held_at then return new; end if;
  if old.held_at is not null then
    if new.removed_at is null then
      raise exception 'This message is being looked at. Close its report in the Staff room, and it comes back.' using errcode = 'P0001';
    end if;
    -- An ArchMod or the Admin who removes it in its chat has decided: it stays hidden, in their name.
    if new.removed_by = me and old.removed_at = old.held_at and public.runs_village(me) then
      new.held_at := null; new.removed_at := now();
      perform public.hold_news(old.id, 'Your message stays hidden', 'The Village Staff read it and decided not to bring it back.');
      return new;
    end if;
    new.removed_at := old.removed_at; new.removed_by := old.removed_by;
    return new;
  end if;
  if old.removed_at is null then
    if new.removed_at is null then new.removed_by := null;
    else new.removed_at := now(); new.removed_by := me; end if;
  elsif new.removed_at is not null then
    new.removed_at := old.removed_at; new.removed_by := old.removed_by;  -- already hidden: the first one stands
  else
    new.removed_by := null;
    if old.removed_by is distinct from me then
      if old.removed_by = old.author_id then
        raise exception 'Its author took this message away, so it stays away.' using errcode = 'P0001';
      elsif not public.runs_village(me) and (old.author_id = me or public.runs_village(old.removed_by)) then
        raise exception 'A Village moderator has to bring this one back.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $function$;
