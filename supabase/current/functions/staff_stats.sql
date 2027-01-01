-- Last changed by 20270122000000_take_a_game_down.sql
-- Before that: 20261205000000_staff_room.sql, 20261227000000_reports_reach_staff.sql
CREATE OR REPLACE FUNCTION public.staff_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'villagers', (select count(*) from public.profiles),
    'new_this_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_this_week', (select count(distinct a) from (
        select author_id as a from public.chat_messages where created_at > now() - interval '7 days' and kind = 'chat'
        union select author_id from public.drafts where created_at > now() - interval '7 days') s),
    'games_live', (select count(*) from public.games where status not in ('draft', 'archived')),
    'games_building', (select count(*) from public.games where status = 'draft'),
    'published_this_week', (select count(*) from public.drafts where status = 'stable' and decided_at > now() - interval '7 days'),
    'games', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'title', g.title, 'status', g.status,
        'mine', public.is_moderator(g.id),
        'waiting', (select count(*) from public.drafts d where d.game_id = g.id and d.status in ('checking', 'open', 'approved') and d.batch_id is null),
        'flags', (select count(*) from public.flags f where f.game_id = g.id and f.status = 'open'
                    and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)),
        'notices', (select count(*) from public.reports r where r.game_id = g.id and r.status = 'notice'))
        order by g.title) from public.games g), '[]'::jsonb));
end $function$;
