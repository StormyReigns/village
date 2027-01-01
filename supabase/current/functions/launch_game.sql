-- Last changed by 20261203000000_game_launch.sql
CREATE OR REPLACE FUNCTION public.launch_game(gid text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare st text;
begin
  if not public.is_village_moderator() then raise exception 'Only Village moderators can launch a game straight away.'; end if;
  update public.games
  set status = case when release_date is not null and release_date > current_date then 'prelaunch' else 'live' end,
      launched_at = now()
  where id = gid and status = 'draft'
  returning status into st;
  if st is null then raise exception 'That game isn''t waiting to launch.'; end if;
  return st;
end $function$;
