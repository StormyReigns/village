-- Last changed by 20270121000000_who_closes_reports.sql
-- Before that: 20261227000000_reports_reach_staff.sql, 20270101000000_mod_team.sql, 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.staff_reports()
 RETURNS TABLE(id bigint, at timestamp with time zone, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean, message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid, body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text, wants_update boolean, sheet_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  select f.id, f.created_at, f.reason, case when ok.act then f.note end, f.game_id, r.id, coalesce(nullif(r.display_name, ''), r.username),
         ok.act,
         f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id,
         case when ok.act or m.removed_at is null then left(coalesce(m.body, d.title, q.body, t.reason, c.name, c.pitch,
           s.title || coalesce(': ' || (select string_agg((k ->> 'name') || coalesce(' (' || (select string_agg(n ->> 'name', ', ') from jsonb_array_elements(k -> 'chips') n) || ')', ''), ' · ')
                                        from jsonb_array_elements(s.sheet -> 'own') k), '')), 500) end,
         coalesce(m.spoiler, q.spoiler, false), m.removed_at is not null or s.hidden_at is not null,
         case when ok.act or m.removed_at is null then coalesce(m.attachments, '[]'::jsonb) else '[]'::jsonb end,
         a.id, coalesce(nullif(a.display_name, ''), a.username), f.wants_update, f.sheet_id
  from public.flags f
  cross join lateral (select public.may_close_report(f.game_id) as act) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.chat_messages m on m.id = f.message_id
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.player_sheets s on s.id = f.sheet_id
  left join public.profiles a on a.id = coalesce(s.profile_id, public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id))
  where f.status = 'open' and a.id is distinct from auth.uid()
  order by f.created_at desc
  limit 200;
end $function$;
