-- Last changed by 20270204000000_chat_in_its_game.sql
-- Before that: 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_place_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t public.chat_topics; about text[];
begin
  if new.topic_id is not null then
    select * into t from public.chat_topics where id = new.topic_id;
    if t.id is null or t.scope <> new.scope or (t.game_id is not null and t.game_id is distinct from new.game_id) then
      raise exception 'That topic isn''t one of this place''s.' using errcode = 'P0001';
    end if;
    if new.thread_key is not null or new.kind <> 'chat' then
      raise exception 'A post starts its own thread.' using errcode = 'P0001';
    end if;
    new.thread_key := 'post:' || new.id;
  elsif new.thread_key like 'post:%' then
    if not exists (select 1 from public.chat_messages m
                   where m.id::text = substr(new.thread_key, 6) and m.thread_key = new.thread_key and m.topic_id is not null
                     and m.scope = new.scope and m.game_id is not distinct from new.game_id) then
      raise exception 'That post isn''t here.' using errcode = 'P0001';
    end if;
  elsif new.scope <> 'game' and new.thread_key is not null then
    raise exception 'Outside a game, a thread is a post.' using errcode = 'P0001';
  elsif new.kind = 'chat' and (new.thread_key like 'card:%' or new.thread_key like 'draft:%') then
    -- An entry's chat, or an update's. In capitals the number is another name, which no chat is read by: it's asked about all the same.
    about := regexp_match(new.thread_key, '^(card|draft):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(~.*)?$', 'i');
    if (about[1] = 'card' and exists (select 1 from public.cards c where c.id = about[2]::uuid and c.game_id is distinct from new.game_id))
       or (about[1] = 'draft' and exists (select 1 from public.drafts d where d.id = about[2]::uuid and d.game_id is distinct from new.game_id)) then
      raise exception 'That isn''t in this game.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $function$;
