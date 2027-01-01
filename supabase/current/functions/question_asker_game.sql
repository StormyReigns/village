-- Last changed by 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.question_asker_game()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.game_id := (select game_id from public.questions where id = new.question_id);
  return new;
end $function$;
