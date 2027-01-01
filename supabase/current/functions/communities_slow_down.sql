-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261111120000_communities.sql
CREATE OR REPLACE FUNCTION public.communities_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.created_at := now(); new.status := 'waiting';
  new.decided_by := null; new.decided_at := null; new.decline_reason := null;
  perform public.limit_hold('community', new.listed_by, new.game_id);
  return new;
end $function$;
