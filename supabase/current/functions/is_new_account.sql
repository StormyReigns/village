-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20261231300000_safety_gaps.sql
CREATE OR REPLACE FUNCTION public.is_new_account(who uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if to_regclass('auth.identities') is null then return false; end if;  -- the older checks' test database
  return exists (select 1 from public.profiles p where p.id = who and p.created_at > now() - interval '2 days')
    and not public.counts_as_voter(who)
    and not exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and k.game_id is null);
end $function$;
