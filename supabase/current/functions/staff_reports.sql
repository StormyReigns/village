-- Last changed by 20270131000000_visitor_reports.sql
-- Before that: 20261227000000_reports_reach_staff.sql, 20270101000000_mod_team.sql, 20270112000000_sheets.sql, 20270121000000_who_closes_reports.sql, 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.staff_reports()
 RETURNS TABLE(id bigint, at timestamp with time zone, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean, message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid, body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text, wants_update boolean, sheet_id uuid, profile_id uuid, urgent boolean, held boolean, author_username text, visitor boolean, contact_email text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare village boolean := auth.uid() is not null and public.runs_village(auth.uid());
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  select f.id, f.created_at, f.reason, case when ok.act then f.note end, f.game_id, r.id, coalesce(nullif(r.display_name, ''), r.username),
         ok.act,
         f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id,
         case when ok.reads then left(coalesce(f.profile_named, m.body, d.title, q.body, t.reason, c.name, c.pitch,
           s.title || coalesce(': ' || (select string_agg((k ->> 'name') || coalesce(' (' || (select string_agg(n ->> 'name', ', ') from jsonb_array_elements(k -> 'chips') n) || ')', ''), ' · ')
                                        from jsonb_array_elements(s.sheet -> 'own') k), '')), 500) end,
         coalesce(m.spoiler, q.spoiler, false), m.removed_at is not null or s.hidden_at is not null,
         case when ok.reads then coalesce(m.attachments, '[]'::jsonb) else '[]'::jsonb end,
         a.id, coalesce(nullif(a.display_name, ''), a.username), f.wants_update, f.sheet_id,
         f.profile_id, public.serious_reason(f.reason), village and m.held_at is not null, a.username,
         f.reporter_id is null, case when village then v.email end
  from public.flags f
  left join public.chat_messages m on m.id = f.message_id
  left join public.visitor_reports v on v.flag_id = f.id
  cross join lateral (select x.act, (x.act or m.removed_at is null) and (m.held_at is null or village) as reads from (select public.may_close_flag(f) as act) x) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.player_sheets s on s.id = f.sheet_id
  left join public.profiles a on a.id = public.flag_about(f)
  where f.status = 'open' and public.may_know_flag(f)
  order by public.serious_reason(f.reason) desc, (f.reporter_id is null), f.created_at desc
  limit 200;
end $function$;
