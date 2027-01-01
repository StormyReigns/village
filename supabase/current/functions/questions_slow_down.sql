-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.questions_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin perform public.limit_hold('question', new.asked_by, new.game_id); return new; end $function$;
