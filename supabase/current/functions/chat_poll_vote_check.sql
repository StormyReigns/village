-- Last changed by 20261202000000_chat_polls.sql
CREATE OR REPLACE FUNCTION public.chat_poll_vote_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  msg record;
  recent int;
begin
  select game_id, poll, removed_at into msg from public.chat_messages where id = new.message_id;
  if msg.poll is null or msg.removed_at is not null then
    raise exception 'That poll isn''t here any more.' using errcode = 'P0001';
  end if;
  if (msg.poll ->> 'ends_at')::timestamptz <= now() then
    raise exception 'This poll has ended.' using errcode = 'P0001';
  end if;
  if new.choice >= jsonb_array_length(msg.poll -> 'options') then
    raise exception 'That choice isn''t in this poll.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (new.message_id <> old.message_id or new.profile_id <> old.profile_id) then
    raise exception 'A vote can only change its choice.' using errcode = 'P0001';
  end if;
  -- Flipping a vote back and forth isn't counted below (it's still one row), and each flip goes
  -- out live to everyone in the game, so a change waits a second after the last (hub, 2026-11-22).
  if tg_op = 'UPDATE' and old.voted_at > now() - interval '1 second' then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;
  select count(*) into recent from public.chat_poll_votes
  where profile_id = new.profile_id and voted_at > now() - interval '1 minute';
  if recent >= 30 then
    raise exception 'Slow down a little: 30 votes a minute at most.' using errcode = 'P0001';
  end if;
  new.game_id := msg.game_id;
  new.voted_at := now();
  return new;
end $function$;
