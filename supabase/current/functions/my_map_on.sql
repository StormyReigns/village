-- Last changed by 20270108000000_map_overlay.sql
CREATE OR REPLACE FUNCTION public.my_map_on(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.games x where x.id = g and x.status <> 'archived' and (x.my_map
    or exists (select 1 from public.game_blocks b where b.game_id = x.id and b.look = 'map' and coalesce(b.map ->> 'picture', '') <> '')))
$function$;
