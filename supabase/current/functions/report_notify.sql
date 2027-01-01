-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20261227000000_reports_reach_staff.sql, 20270112000000_sheets.sql, 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.report_notify(f flags)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, f.game_id, 'report_new', jsonb_strip_nulls(jsonb_build_object(
    'flag', f.id, 'message', f.message_id, 'draft', f.draft_id, 'profile', f.profile_id, 'reason', f.reason,
    'urgent', case when public.serious_reason(f.reason) then true end,
    'title', case when public.serious_reason(f.reason) then 'An urgent report' else 'A new report' end, 'href', '/staff'))
  from (select m.profile_id as id from public.moderators m where m.game_id is null
          or (m.game_id = f.game_id and m.appointed_at is not null and not public.serious_reason(f.reason))
        union select p.id from public.profiles p where p.is_founder) s
  where s.id is distinct from public.flag_about(f)
$function$;
