-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.reported_here(g text)
 RETURNS TABLE(message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id
  from public.flags f
  where f.game_id = g and f.status = 'open' and f.sheet_id is null and not public.serious_reason(f.reason) and public.can_handle_report(g)
    and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
    and case
      when f.message_id is not null then exists (select 1 from public.chat_messages m where m.id = f.message_id and m.removed_at is null)
      when f.draft_id is not null then exists (select 1 from public.drafts d where d.id = f.draft_id and d.status in ('checking', 'open', 'approved', 'preview'))
      when f.question_id is not null then exists (select 1 from public.questions q where q.id = f.question_id and q.status <> 'removed')
      when f.video_id is not null then exists (select 1 from public.videos v where v.id = f.video_id and v.status = 'live')
      when f.tier_placement_id is not null then exists (select 1 from public.tier_placements t where t.id = f.tier_placement_id and t.reason is not null)
      else exists (select 1 from public.communities c where c.id = f.community_id and c.status = 'live') end
  limit 200
$function$;
