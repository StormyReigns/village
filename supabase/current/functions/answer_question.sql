-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.answer_question(q uuid, card uuid, reply text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.questions;
  words text := trim(coalesce(reply, ''));
begin
  if auth.uid() is null then raise exception 'Sign in to answer.'; end if;
  select * into r from public.questions where id = q for update;
  if r.id is null or r.status = 'removed' then raise exception 'That question is gone.'; end if;
  if r.status <> 'open' then raise exception 'That question has already been answered.'; end if;
  -- The entry must be in this game's app now: on Stable, in a Block that's on a Page.
  if not exists (
    select 1 from public.cards cd
    join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
    join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key and b.page_key is not null
    where cd.id = card and cd.game_id = r.game_id) then
    raise exception 'Pick an entry that''s in the app.';
  end if;
  if char_length(words) < 3 then raise exception 'Write a short reply for the asker.'; end if;
  if char_length(words) > 500 then raise exception 'Keep the reply short: 500 characters at most.'; end if;
  perform public.limit_hold('answer', auth.uid(), r.game_id);
  update public.questions
  set status = 'answered', reply = words, answer_card_id = card, answer_draft_id = null,
      answered_by = auth.uid(), answered_at = now()
  where id = q;
  perform public.send_question_reply(q);
end $function$;
