-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261231200000_answers_and_votes.sql
CREATE OR REPLACE FUNCTION public.vote_chat(p_message bigint, p_value integer)
 RETURNS TABLE(message_id bigint, helped integer, agree integer, disagree integer, votes integer, mine smallint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  me   uuid := auth.uid();
  msg  public.chat_messages%rowtype;
  what text;
  had  smallint;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if public.is_seed(me) then raise exception 'Seed accounts vote only through the seed script.' using errcode = 'P0001'; end if;
  if p_value is not null and p_value not in (1, -1) then raise exception 'That isn''t a vote.' using errcode = 'P0001'; end if;
  select v.value into had from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
  if had is distinct from p_value then
    if p_value is not null then
      select * into msg from public.chat_messages m where m.id = p_message;
      if msg.id is null or msg.removed_at is not null or msg.kind <> 'chat' then
        raise exception 'That message isn''t here any more.' using errcode = 'P0001';
      end if;
      -- What its post's topic is for (the post itself, or the post this replies to).
      select t.kind into what from public.chat_messages p join public.chat_topics t on t.id = p.topic_id
      where p.thread_key = msg.thread_key and p.thread_key = 'post:' || p.id and p.removed_at is null;
      if msg.topic_id is not null then
        if what is distinct from 'opinion' then raise exception 'This post isn''t one to agree or disagree with.' using errcode = 'P0001'; end if;
      elsif what is distinct from 'help' then
        raise exception 'Only replies in a Help post can be marked as helping.' using errcode = 'P0001';
      elsif p_value <> 1 then
        raise exception 'Replies can''t be voted down.' using errcode = 'P0001';
      elsif msg.author_id = me then
        raise exception 'Someone else has to say it helped.' using errcode = 'P0001';
      end if;
    end if;
    perform public.limit_votes('chat_vote', me);
    if p_value is null then
      delete from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
    else
      insert into public.chat_votes (message_id, profile_id, value, game_id) values (p_message, me, p_value, msg.game_id)
      on conflict on constraint chat_votes_pkey do update set value = excluded.value, created_at = now();
    end if;
  end if;
  return query select * from public.chat_vote_counts(array[p_message]);
end $function$;
