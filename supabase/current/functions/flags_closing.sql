-- Last changed by 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.flags_closing()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if public.may_close_report(old.game_id)
     and not public.flag_about_me(old.message_id, old.draft_id, old.question_id, old.video_id, old.tier_placement_id, old.community_id)
     and not public.sheet_is_mine(old.sheet_id) then
    return new;
  end if;
  return null;  -- this report stays as it was; whatever closed it carries on
end $function$;
