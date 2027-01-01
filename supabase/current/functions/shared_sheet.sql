-- Last changed by 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.shared_sheet(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('id', s.id, 'game', s.game_id, 'block', s.block_key, 'title', s.title, 'sheet', s.sheet, 'updated_at', s.updated_at,
    'maker', coalesce(nullif(btrim(p.display_name), ''), p.username))
  from public.player_sheets s
  join public.games g on g.id = s.game_id and g.status <> 'archived'
  join public.profiles p on p.id = s.profile_id
  where s.id = p_id and s.shared and s.hidden_at is null
    and not exists (select 1 from public.mutes m where m.profile_id = s.profile_id and m.lifted_at is null
                    and (m.until is null or m.until > now()) and (m.game_id is null or m.game_id = s.game_id))
$function$;
