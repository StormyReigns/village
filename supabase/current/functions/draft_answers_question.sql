-- Last changed by 20261220100000_limits.sql
-- Before that: 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.draft_answers_question()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.question_id is null or new.status is not distinct from old.status or new.status <> 'stable' then return new; end if;
  begin
    update public.questions
    set status = 'answered',
        reply = coalesce(nullif(trim(new.reply), ''), 'Updated ' || new.title),
        answer_card_id = new.card_id, answer_draft_id = new.id,
        answered_by = new.author_id, answered_at = now()
    where id = new.question_id and status = 'open';
    if found then perform public.send_question_reply(new.question_id); end if;
  exception when others then
    raise warning 'Question % not marked answered by Draft %: %', new.question_id, new.id, sqlerrm;
  end;
  return new;
end $function$;
