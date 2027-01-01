-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_place_ok(p_scope text, p_game text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p_scope = 'game' then exists (select 1 from public.games g where g.id = p_game)
    when p_scope in ('site', 'talk') then p_game is null
    else false end
$function$;
