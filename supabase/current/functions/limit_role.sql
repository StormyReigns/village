-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.limit_role(k text, who uuid, g text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare starter boolean;
begin
  if exists (select 1 from public.profiles p where p.id = who and p.is_founder) then return 'admin'; end if;
  if exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null) then return 'archmod'; end if;
  if exists (select 1 from public.moderators m where m.profile_id = who and m.appointed_at is not null and (g is null or m.game_id = g)) then return 'mod'; end if;
  starter := exists (select 1 from public.moderators m where m.profile_id = who and (g is null or m.game_id = g));
  -- As before: starting a game doesn't lift a new account's limits on messages, only those on building that game.
  if starter and k not in ('message', 'message_hour') then return 'starter'; end if;
  if (case when k in ('video', 'video_day') then exists (select 1 from public.profiles p where p.id = who and p.created_at > now() - interval '7 days')
           else auth.uid() is not null and public.is_new_in(who, g) end) then return 'new'; end if;  -- the SQL Editor and seeds aren't new
  return case when starter then 'starter' else 'villager' end;
end $function$;
