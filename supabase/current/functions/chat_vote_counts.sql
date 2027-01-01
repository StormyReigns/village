-- Last changed by 20261231200000_answers_and_votes.sql
CREATE OR REPLACE FUNCTION public.chat_vote_counts(ids bigint[])
 RETURNS TABLE(message_id bigint, helped integer, agree integer, disagree integer, votes integer, mine smallint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select t.id,
         case when t.post then 0 else t.ups end,
         case when t.post and (t.mine is not null or t.ups + t.downs >= r.show_after) then t.ups end,
         case when t.post and (t.mine is not null or t.ups + t.downs >= r.show_after) then t.downs end,
         t.ups + t.downs, t.mine
  from (
    select m.id, m.topic_id is not null as post,
           count(*) filter (where v.value = 1)::int as ups, count(*) filter (where v.value = -1)::int as downs,
           max(v.value) filter (where v.profile_id = auth.uid()) as mine
    from public.chat_messages m join public.chat_votes v on v.message_id = m.id
    where m.id = any(ids[1:500]) and m.removed_at is null
    group by m.id
  ) t cross join public.forum_vote_rules() r
$function$;
