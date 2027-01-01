-- Last changed by 20261220000000_moderator_powers.sql
CREATE OR REPLACE FUNCTION public.batch_vote_stays_put()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.batch_id is distinct from old.batch_id or new.voter_id is distinct from old.voter_id then
    raise exception 'A vote can only change its value.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
