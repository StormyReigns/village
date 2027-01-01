-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.launch_waiting(who uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w record;
begin
  for w in select v.game_id from public.game_votes v join public.games g on g.id = v.game_id and g.status = 'draft' where v.voter_id = who loop
    begin
      perform public.launch_by_votes(w.game_id);
    exception when others then
      raise warning 'Game % not launched by its votes: %', w.game_id, sqlerrm;
    end;
  end loop;
end $function$;
