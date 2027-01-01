-- Last changed by 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.send_question_reply(q uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.questions;
  c record;
  n int;
begin
  select * into r from public.questions where id = q;
  if r.id is null or r.status <> 'answered' then return 0; end if;
  select cd.block_key, cd.slug, b.page_key, b.type, rev.content->>'name' as name into c
  from public.cards cd
  left join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key
  left join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
  left join public.card_revisions rev on rev.id = p.revision_id
  where cd.id = r.answer_card_id;
  insert into public.inbox (profile_id, game_id, type, payload)
  select w.who, r.game_id, 'question_answered', jsonb_strip_nulls(jsonb_build_object(
    'question', r.id, 'reply', left(r.reply, 140), 'by', r.answered_by, 'draft', r.answer_draft_id,
    'card', r.answer_card_id, 'entry', left(c.name, 80), 'block', c.block_key, 'blockType', c.type, 'slug', c.slug, 'page', c.page_key))
  from (select r.asked_by as who union select a.profile_id from public.question_askers a where a.question_id = r.id) w
  where w.who is not null and w.who is distinct from r.answered_by;
  get diagnostics n = row_count;
  return n;
end $function$;
