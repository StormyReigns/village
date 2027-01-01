-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.staff_limits(p_game text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare made jsonb;
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object(
    'kind', d.kind, 'section', d.section, 'title', d.title, 'note', d.note, 'per_game', d.per_game,
    'single', d.single, 'low', d.low, 'high', d.high,
    'games', (select coalesce(jsonb_agg(distinct x.game_id), '[]') from public.limit_settings x where x.kind = d.kind and x.game_id is not null),
    'normal', d.normal,
    'village', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id is null),
    'game', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id = p_game)
  ) order by d.position) into made
  from public.limit_kinds d where p_game is null or d.per_game;
  return coalesce(made, '[]');
end $function$;
