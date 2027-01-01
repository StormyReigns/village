-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.launch_by_votes(g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare one text := current_setting('request.jwt.claim.sub', true); all_of text := current_setting('request.jwt.claims', true);
begin
  if not exists (select 1 from public.games x where x.id = g and x.status = 'draft') then return; end if;
  if (select l.counted from public.launch_votes(g) l) < 5 then return; end if;
  perform set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
  update public.games
  set status = case when release_date is not null and release_date > current_date then 'prelaunch' else 'live' end, launched_at = now()
  where id = g and status = 'draft';
  perform set_config('request.jwt.claim.sub', coalesce(one, ''), true), set_config('request.jwt.claims', coalesce(all_of, ''), true);
end $function$;
