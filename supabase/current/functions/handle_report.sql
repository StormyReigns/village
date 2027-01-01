-- Last changed by 20270121000000_who_closes_reports.sql
-- Before that: 20261227000000_reports_reach_staff.sql, 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.handle_report(p_flag bigint, p_hide boolean DEFAULT false, p_why text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me  uuid := auth.uid();
  f   public.flags%rowtype;
  why text := nullif(btrim(coalesce(p_why, '')), '');
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into f from public.flags where id = p_flag for update;
  -- The same words for "not there", "not yours to handle" and "it's about you", so nothing is learned.
  if f.id is null or not public.may_close_report(f.game_id)
     or public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id) or public.sheet_is_mine(f.sheet_id) then
    raise exception 'That report isn''t yours to handle.' using errcode = 'P0001';
  end if;
  if f.status <> 'open' then raise exception 'Someone already handled this one.' using errcode = 'P0001'; end if;
  if char_length(why) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  if p_hide and f.message_id is null and f.sheet_id is null then raise exception 'Only a message or a sheet can be hidden here.' using errcode = 'P0001'; end if;
  if not public.count_write('report_handle', me, 300, interval '1 hour') then
    raise exception 'Slow down a little: 300 reports an hour at most.' using errcode = 'P0001';
  end if;
  if p_hide then
    update public.chat_messages set removed_at = now(), removed_by = me where id = f.message_id and removed_at is null;
    update public.player_sheets s set hidden_at = now(), hidden_by = me where s.id = f.sheet_id and s.hidden_at is null;
    if f.sheet_id is not null and found then
      perform public.mod_note('sheet_hidden', f.game_id, (select s.profile_id from public.player_sheets s where s.id = f.sheet_id), p_flag => f.id, p_ref => f.sheet_id::text, p_reason => why);
    end if;
  end if;
  update public.flags x set status = 'resolved', handled_by = me, handled_at = now(), handled_note = why
  where x.status = 'open'
    and (x.message_id, x.draft_id, x.question_id, x.video_id, x.tier_placement_id, x.community_id)
        is not distinct from (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
    and x.sheet_id is not distinct from f.sheet_id;
end $function$;
