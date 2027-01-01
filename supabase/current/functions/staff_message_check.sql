-- Last changed by 20261205000000_staff_room.sql
CREATE OR REPLACE FUNCTION public.staff_message_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare recent int;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  new.removed_at := null;
  new.removed_by := null;
  select count(*) into recent from public.staff_messages
  where author_id = new.author_id and created_at > now() - interval '1 minute';
  if recent >= 20 then
    raise exception 'Slow down a little: 20 messages a minute at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
