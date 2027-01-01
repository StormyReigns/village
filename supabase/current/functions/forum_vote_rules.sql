-- Last changed by 20261231200000_answers_and_votes.sql
CREATE OR REPLACE FUNCTION public.forum_vote_rules()
 RETURNS TABLE(show_after integer)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select 5 $function$;
