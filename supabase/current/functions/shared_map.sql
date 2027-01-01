-- Last changed by 20270108000000_map_overlay.sql
-- Before that: 20270107000000_my_map.sql
CREATE OR REPLACE FUNCTION public.shared_map(p_map uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', m.id, 'game', m.game_id, 'updated_at', m.updated_at, 'base', m.layout -> 'base',
    'maker', coalesce(nullif(btrim(p.display_name), ''), p.username),
    'pins', coalesce((select jsonb_agg(x - 'label' order by o) from jsonb_array_elements(m.layout -> 'pins') with ordinality t(x, o)
                      where not x ? 'note'), '[]'::jsonb))
  from public.player_maps m
  join public.profiles p on p.id = m.profile_id
  where m.id = p_map and m.shared and public.my_map_on(m.game_id)
$function$;
