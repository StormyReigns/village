-- Last changed by 20261224000000_own_messages.sql
CREATE OR REPLACE FUNCTION public.remove_message(mid bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me  uuid := auth.uid();
  msg public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = mid for update;
  if msg.id is null or msg.removed_at is not null then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if msg.author_id is distinct from me or msg.kind <> 'chat' then
    raise exception 'You can only remove your own messages.' using errcode = 'P0001';
  end if;
  if msg.topic_id is not null and exists (
    select 1 from public.chat_messages r
    where r.thread_key = 'post:' || mid and r.id <> mid and r.author_id is distinct from me and r.removed_at is null) then
    raise exception 'Others have replied, so this post stays. You can still edit it.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_remove', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 removals an hour at most.' using errcode = 'P0001';
  end if;
  update public.chat_messages set removed_at = now(), removed_by = me where id = mid;
end $function$;
