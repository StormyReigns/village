-- Last changed by 20261224000000_own_messages.sql
CREATE OR REPLACE FUNCTION public.edit_message(mid bigint, words text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me    uuid := auth.uid();
  msg   public.chat_messages%rowtype;
  tidy  text := btrim(coalesce(words, ''), E' \t\r\n');
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = mid for update;
  -- The same words for "not there" and "removed", so nothing is learned about a hidden message.
  if msg.id is null or msg.removed_at is not null then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if msg.author_id is distinct from me or msg.kind <> 'chat' then
    raise exception 'You can only edit your own messages.' using errcode = 'P0001';
  end if;
  if tidy = msg.body then return; end if;
  if tidy = '' and (msg.poll is not null or msg.topic_id is not null or jsonb_array_length(coalesce(msg.attachments, '[]'::jsonb)) = 0) then
    raise exception 'A message needs some words. To take it away, remove it.' using errcode = 'P0001';
  end if;
  if char_length(tidy) > 4000 then raise exception '4000 characters at most.' using errcode = 'P0001'; end if;
  if msg.poll is not null and exists (select 1 from public.chat_poll_votes v where v.message_id = mid) then
    raise exception 'People have voted in this poll, so its question stays as it is.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_edit', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 edits an hour at most.' using errcode = 'P0001';
  end if;
  update public.chat_messages set body = tidy where id = mid;
end $function$;
