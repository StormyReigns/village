-- Last changed by 20270114000000_delete_blocks.sql
CREATE OR REPLACE FUNCTION public.sheets_block(g text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(b.title, 'Sheets') from public.game_blocks b
  where b.game_id = g and b.type = 'planner' and b.page_key is not null
    and b.plan_setup -> 'sheets' = 'true'::jsonb and nullif(b.plan_setup ->> 'roster', '') is null
  order by b.position limit 1
$function$;
