-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.count_appointed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    if new.game_id is null or new.appointed_at is not null then perform public.launch_waiting(new.profile_id); end if;
  exception when others then
    raise warning 'Games waiting on % not looked at: %', new.profile_id, sqlerrm;
  end;
  return null;
end $function$;
