-- Last changed by 20261212000000_rewards.sql
CREATE OR REPLACE FUNCTION public.market_day_thanks(at timestamp with time zone DEFAULT now(), post boolean DEFAULT true)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  fin    timestamptz := (date_trunc('week', at at time zone 'UTC') + interval '4 hours') at time zone 'UTC';
  start  timestamptz;
  mday   date;
  g      record;
  posted int := 0;
begin
  if at < fin then fin := fin - interval '7 days'; end if;
  start := fin - interval '7 days';
  mday := (fin at time zone 'UTC')::date - 1;
  for g in
    select distinct d.game_id from public.drafts d
    where d.status = 'stable' and coalesce(d.decided_at, d.created_at) >= start and coalesce(d.decided_at, d.created_at) < fin
      and not exists (select 1 from public.market_day_builders m where m.game_id = d.game_id and m.market_day = mday)
  loop
    insert into public.market_day_builders (game_id, market_day, profile_id, changes, place)
    select g.game_id, mday, x.author_id, x.changes, row_number() over (order by x.changes desc, x.first_at)
    from (select d.author_id, count(*)::int as changes, min(coalesce(d.decided_at, d.created_at)) as first_at
          from public.drafts d
          where d.game_id = g.game_id and d.status = 'stable'
            and coalesce(d.decided_at, d.created_at) >= start and coalesce(d.decided_at, d.created_at) < fin
          group by d.author_id) x
    on conflict do nothing;
    if post then posted := posted + public.market_day_post(g.game_id, mday); end if;
  end loop;
  return posted;
end $function$;
