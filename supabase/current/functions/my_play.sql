-- Last changed by 20270118000000_my_play_links.sql
CREATE OR REPLACE FUNCTION public.my_play(g text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'marks', (select coalesce(jsonb_agg(m.mark), '[]'::jsonb) from public.player_marks m where m.profile_id = (select auth.uid()) and m.game_id = g),
    'links', public.my_links(g))
$function$;
