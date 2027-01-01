-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20270101000000_mod_team.sql, 20270105000000_concerns.sql, 20270121000000_who_closes_reports.sql
CREATE OR REPLACE FUNCTION public.staff_log(p_before bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_game text DEFAULT NULL::text, p_about uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id bigint, at timestamp with time zone, actor uuid, actor_name text, action text, game_id text, target uuid, target_name text, message_id bigint, draft_id uuid, subject text, reason text, wants_update boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare admin boolean := exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder);
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select l.id, l.at, l.actor, coalesce(nullif(a.display_name, ''), a.username), l.action, l.game_id, l.target, coalesce(nullif(t.display_name, ''), t.username),
         l.message_id, l.draft_id, case when l.action <> 'name_reset' or public.runs_village(auth.uid()) then l.subject end,
         case when l.flag_id is null or public.may_close_report(l.game_id) then l.reason end,
         case when l.flag_id is not null then (select bool_or(f.wants_update) from public.flags f join public.flags one on one.id = l.flag_id
           where (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id, f.sheet_id, f.profile_id)
             is not distinct from (one.message_id, one.draft_id, one.question_id, one.video_id, one.tier_placement_id, one.community_id, one.sheet_id, one.profile_id)) end
  from public.mod_log l left join public.profiles a on a.id = l.actor left join public.profiles t on t.id = l.target
  where (p_before is null or l.id < p_before) and (p_game is null or l.game_id = p_game)
    and (p_about is null or l.actor = p_about or l.target = p_about)
    and (not l.serious or public.runs_village(auth.uid()))
    and not (l.target is not distinct from auth.uid() and (l.flag_id is not null or l.action ~ '^(ban|mute)' or (l.action ~ '^concern_' and not admin)))
  order by l.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $function$;
