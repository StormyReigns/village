-- Last changed by 20270111000000_walkthroughs.sql
CREATE OR REPLACE FUNCTION public.draft_room(p_action text, p_content jsonb)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select case
    when p_action = 'setup' then 200000
    when p_action = 'edit' and jsonb_path_exists(p_content, '$.sections[*] ? (@.text starts with "[walkthrough]")') then 60000
    else 20000 end
$function$;
