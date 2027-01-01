-- Last changed by 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.video_rank_amount(k text)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select s.amount from public.limit_settings s where s.kind = k and s.role = 'villager' and s.game_id is null),
                  (select (d.normal ->> 'villager')::int from public.limit_kinds d where d.kind = k))::numeric
$function$;
