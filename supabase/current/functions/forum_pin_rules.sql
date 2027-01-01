-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.forum_pin_rules()
 RETURNS TABLE(max_pins integer, top_builders integer, min_live integer)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select 3, 5, 10 $function$;
