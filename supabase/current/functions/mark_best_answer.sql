-- Last changed by 20261231200000_answers_and_votes.sql
CREATE OR REPLACE FUNCTION public.mark_best_answer(p_message bigint, p_on boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me   uuid := auth.uid();
  msg  public.chat_messages%rowtype;
  post public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether it''s the best answer.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = p_message;
  select * into post from public.chat_messages p
  where p.thread_key = msg.thread_key and p.thread_key = 'post:' || p.id and p.id <> msg.id;
  if post.id is null or msg.kind <> 'chat' or msg.removed_at is not null or post.removed_at is not null then
    raise exception 'That reply isn''t here any more.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.chat_topics t where t.id = post.topic_id and t.kind = 'help') then
    raise exception 'Only a Help post has a best answer.' using errcode = 'P0001';
  end if;
  if post.author_id is distinct from me and not public.is_moderator(post.game_id) and not public.runs_village(me) then
    raise exception 'Only the person who asked, or a moderator, picks the best answer.' using errcode = 'P0001';
  end if;
  if p_on = exists (select 1 from public.chat_answers a where a.post_id = post.id and a.message_id = msg.id) then return; end if;
  if not public.count_write('best_answer', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 best answers an hour at most.' using errcode = 'P0001';
  end if;
  if p_on then
    insert into public.chat_answers (post_id, message_id, marked_by, game_id) values (post.id, msg.id, me, post.game_id)
    on conflict (post_id) do update
      set message_id = excluded.message_id, marked_by = excluded.marked_by, created_at = now();
  else
    delete from public.chat_answers a where a.post_id = post.id and a.message_id = msg.id;
  end if;
end $function$;
