-- Last changed by 20261202000000_chat_polls.sql
CREATE OR REPLACE FUNCTION public.close_poll(mid bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare msg record;
begin
  select game_id, author_id, poll into msg from public.chat_messages where id = mid;
  if msg.poll is null then
    raise exception 'That poll isn''t here any more.' using errcode = 'P0001';
  end if;
  if auth.uid() is null or (msg.author_id <> auth.uid() and not public.is_moderator(msg.game_id)) then
    raise exception 'Only the person who asked (or a moderator) can end this poll.' using errcode = 'P0001';
  end if;
  if (msg.poll ->> 'ends_at')::timestamptz > now() then
    update public.chat_messages set poll = jsonb_set(poll, '{ends_at}', to_jsonb(now())) where id = mid;
  end if;
end $function$;
