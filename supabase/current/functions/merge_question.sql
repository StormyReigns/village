-- Last changed by 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.merge_question(dup uuid, into_q uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d public.questions;
  t public.questions;
begin
  select * into d from public.questions where id = dup for update;
  select * into t from public.questions where id = into_q for update;
  if d.id is null or t.id is null or d.id = t.id or d.game_id <> t.game_id then raise exception 'Pick two questions from the same game.'; end if;
  if not public.is_moderator(d.game_id) then raise exception 'Only moderators can merge questions.'; end if;
  insert into public.question_askers (question_id, profile_id, game_id)
  select t.id, w.who, t.game_id
  from (select d.asked_by as who union select a.profile_id from public.question_askers a where a.question_id = d.id) w
  where w.who is not null and w.who is distinct from t.asked_by
  on conflict do nothing;
  update public.questions set status = 'removed', merged_into = t.id where id = d.id;
end $function$;
