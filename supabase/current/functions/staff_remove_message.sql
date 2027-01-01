-- Last changed by 20261205000000_staff_room.sql
CREATE OR REPLACE FUNCTION public.staff_remove_message(mid bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m public.staff_messages;
begin
  select * into m from public.staff_messages where id = mid;
  if m.id is null then raise exception 'That message isn''t here any more.' using errcode = 'P0001'; end if;
  if not public.is_staff() or (m.author_id <> auth.uid() and not public.is_moderator(null)) then
    raise exception 'Only the person who wrote it, or a Village-wide moderator, can take it back.' using errcode = 'P0001';
  end if;
  update public.staff_messages set removed_at = now(), removed_by = auth.uid() where id = mid and removed_at is null;
end $function$;
