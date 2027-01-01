-- Last changed by 20270121000000_who_closes_reports.sql
-- Before that: 20261227000000_reports_reach_staff.sql, 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.report_notify(f flags)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, f.game_id, 'report_new', jsonb_strip_nulls(jsonb_build_object(
    'flag', f.id, 'message', f.message_id, 'draft', f.draft_id, 'reason', f.reason, 'title', 'A new report', 'href', '/staff'))
  from (select m.profile_id as id from public.moderators m where m.game_id is null or (m.game_id = f.game_id and m.appointed_at is not null)
        union select p.id from public.profiles p where p.is_founder) s
  where s.id is distinct from public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
    and s.id is distinct from (select x.profile_id from public.player_sheets x where x.id = f.sheet_id)
$function$;
