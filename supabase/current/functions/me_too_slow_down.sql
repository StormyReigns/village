-- Last changed by 20261108000000_questions.sql
CREATE OR REPLACE FUNCTION public.me_too_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare recent int;
begin
  select count(*) into recent from public.question_askers
  where profile_id = new.profile_id and created_at > now() - interval '1 hour';
  if recent >= 60 then
    raise exception 'Slow down a little: 60 "me too"s an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
