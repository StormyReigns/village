-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261101120000_chat_reactions_system.sql
CREATE OR REPLACE FUNCTION public.reactions_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin perform public.limit_hold('reaction', new.profile_id, new.game_id); return new; end $function$;
