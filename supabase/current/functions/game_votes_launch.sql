-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20261203000000_game_launch.sql, 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.game_votes_launch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    perform public.launch_by_votes(new.game_id);
  exception when others then
    -- Never fail the vote: a moderator can launch it instead.
    raise warning 'Game % not launched by its votes: %', new.game_id, sqlerrm;
  end;
  return new;
end $function$;
