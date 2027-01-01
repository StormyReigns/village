-- Last changed by 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.reopen_question(q uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.questions;
begin
  select * into r from public.questions where id = q for update;
  if r.id is null or r.status = 'removed' then raise exception 'That question is gone.'; end if;
  if r.status <> 'answered' then raise exception 'That question is still open.'; end if;
  if auth.uid() is null or (r.asked_by is distinct from auth.uid() and not public.is_moderator(r.game_id)) then
    raise exception 'Only the asker or a moderator can reopen a question.';
  end if;
  update public.questions
  set status = 'open', reply = null, answer_card_id = null, answer_draft_id = null, answered_by = null, answered_at = null
  where id = q;
end $function$;
