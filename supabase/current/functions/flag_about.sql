-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.flag_about(f flags)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(f.profile_id, (select s.profile_id from public.player_sheets s where s.id = f.sheet_id),
    public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id))
$function$;
