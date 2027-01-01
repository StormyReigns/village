-- Last changed by 20270116000000_sheet_numbers.sql
CREATE OR REPLACE FUNCTION public.shared_sheets(g text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) from (
    select y.j, y.at from (
      select distinct on (s.profile_id)
        jsonb_build_object('id', s.id, 'block', s.block_key, 'title', s.title, 'rows', jsonb_array_length(s.sheet -> 'rows'),
          'maker', coalesce(nullif(btrim(p.display_name), ''), p.username)) as j, s.updated_at as at
      from public.player_sheets s
      join public.games a on a.id = s.game_id and a.status <> 'archived'
      join public.profiles p on p.id = s.profile_id
      where s.game_id = g and s.shared and s.hidden_at is null and jsonb_array_length(s.sheet -> 'rows') >= 2
        and not exists (select 1 from public.mutes m where m.profile_id = s.profile_id and m.lifted_at is null
                        and (m.until is null or m.until > now()) and (m.game_id is null or m.game_id = s.game_id))
      order by s.profile_id, s.updated_at desc
    ) y order by y.at desc limit 6
  ) x
$function$;
