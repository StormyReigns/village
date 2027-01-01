-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20270101000000_mod_team.sql, 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.report_place(f flags)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when f.profile_id is not null then 'a villager''s profile' else concat_ws(' › ',
    coalesce((select coalesce(g.short_title, g.title) from public.games g where g.id = f.game_id),
             case (select m.scope from public.chat_messages m where m.id = f.message_id) when 'site' then 'the site forum' when 'talk' then 'Village talk' else 'Village' end),
    case when f.message_id is not null then (select t.name from public.chat_messages m
           join public.chat_messages p on m.thread_key = 'post:' || p.id join public.chat_topics t on t.id = p.topic_id where m.id = f.message_id)
         when f.draft_id is not null then (select d.title from public.drafts d where d.id = f.draft_id)
         when f.question_id is not null then 'a question' when f.video_id is not null then 'a video'
         when f.tier_placement_id is not null then 'a tier list' when f.community_id is not null then 'a community link' when f.sheet_id is not null then 'a shared sheet' end) end
$function$;
