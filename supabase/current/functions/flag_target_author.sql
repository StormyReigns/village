-- Last changed by 20261227000000_reports_reach_staff.sql
CREATE OR REPLACE FUNCTION public.flag_target_author(mid bigint, did uuid, qid uuid, vid uuid, tid uuid, cid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when mid is not null then (select author_id from public.chat_messages where id = mid)
    when did is not null then (select author_id from public.drafts where id = did)
    when qid is not null then (select asked_by from public.questions where id = qid)
    when vid is not null then (select added_by from public.videos where id = vid)
    when tid is not null then (select l.profile_id from public.tier_placements p join public.tier_lists l on l.id = p.list_id where p.id = tid)
    when cid is not null then (select listed_by from public.communities where id = cid) end
$function$;
