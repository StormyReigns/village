-- Last changed by 20261220200000_own_drafts.sql
-- Before that: 20261220000000_moderator_powers.sql
CREATE OR REPLACE FUNCTION public.drafts_client_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- The publishing functions run as their owner, so this only checks the browser.
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if old.status = 'stable' then
    raise exception 'That Draft is already in the app.' using errcode = 'P0001';
  end if;
  if old.status = 'withdrawn' and new.status is distinct from old.status and new.status <> 'removed' then
    raise exception 'Its author withdrew this update.' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and new.status not in ('declined', 'removed', 'open') then
    raise exception 'Publish a Draft with the Publish button.' using errcode = 'P0001';
  end if;
  if new.decided_by is not null and new.decided_by is distinct from auth.uid() then
    raise exception 'A decision is signed by whoever makes it.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
