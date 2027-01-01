-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20261021120000_moderation.sql, 20261108000000_questions.sql, 20261108180000_videos.sql, 20261109000000_tier_lists.sql, 20261111120000_communities.sql, 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.flag_game()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.profile_named := null;
  if new.profile_id is not null then
    if new.profile_id = new.reporter_id then raise exception 'That''s you. You can change your name on your profile.' using errcode = 'P0001'; end if;
    select concat_ws(' · ', nullif(p.display_name, ''), p.username) into new.profile_named from public.profiles p where p.id = new.profile_id;
  end if;
  if new.sheet_id is not null and not exists (select 1 from public.player_sheets s where s.id = new.sheet_id and s.shared and s.hidden_at is null) then
    raise exception 'That sheet isn''t shared any more.' using errcode = 'P0001';
  end if;
  new.game_id := coalesce(
    (select s.game_id from public.player_sheets s where s.id = new.sheet_id),
    (select game_id from public.chat_messages where id = new.message_id),
    (select game_id from public.drafts where id = new.draft_id),
    (select game_id from public.questions where id = new.question_id),
    (select game_id from public.videos where id = new.video_id),
    (select l.game_id from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.id = new.tier_placement_id),
    (select game_id from public.communities where id = new.community_id));
  return new;
end $function$;
