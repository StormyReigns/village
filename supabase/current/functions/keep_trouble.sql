-- Last changed by 20270201000000_trouble.sql
CREATE OR REPLACE FUNCTION public.keep_trouble(p_browser boolean, p_same text, p_name text, p_line text, p_stack text, p_path text, p_build text, p_times integer DEFAULT 1)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  k text := md5(coalesce(p_same, ''));
  n integer := least(greatest(coalesce(p_times, 1), 1), 1000);
  t public.trouble%rowtype;
  hour timestamptz := now() - interval '1 hour';
  sent integer; from_browsers integer;
begin
  if p_browser is null or coalesce(p_name, '') = '' then return null; end if;
  perform pg_advisory_xact_lock(hashtext('public.trouble'));  -- one at a time, so the counts are right
  select * into t from public.trouble x where x.browser = p_browser and x.same = k;
  if t.id is null then
    -- New ones: 20 an hour from browsers (anyone can make them up), 60 from the server. Past that they aren't kept or told.
    if (select count(*) from public.trouble x where x.browser = p_browser and x.first_at > hour) >= (case when p_browser then 20 else 60 end) then return null; end if;
    -- Full: the one that's been quiet longest makes room, never for the other side.
    delete from public.trouble x where x.id in (select y.id from public.trouble y where y.browser = p_browser order by y.last_at desc, y.id desc offset 99);
    insert into public.trouble (browser, same, name, line, stack, path, build, times)
    values (p_browser, k, left(p_name, 40), left(coalesce(p_line, ''), 300), left(coalesce(p_stack, ''), 600), left(coalesce(p_path, ''), 120), left(coalesce(p_build, ''), 40), n)
    returning * into t;
  else
    update public.trouble x set times = least(x.times::bigint + n, 1000000), last_at = now(), line = left(coalesce(p_line, ''), 300),
      stack = left(coalesce(p_stack, ''), 600), path = left(coalesce(p_path, ''), 120), build = left(coalesce(p_build, ''), 40)
    where x.id = t.id;
  end if;

  select count(*), count(*) filter (where x.browser) into sent, from_browsers from public.trouble x, unnest(x.told) w where w > hour;
  if sent >= 30 or (p_browser and from_browsers >= 20) or exists (select 1 from unnest(t.told) w where w > now() - interval '10 minutes') then
    update public.trouble x set held = least(x.held::bigint + n, 1000000) where x.id = t.id;
    return null;
  end if;
  update public.trouble x set held = 0, told = array(select w from unnest(x.told) w where w > hour) || now() where x.id = t.id;
  return t.held + n - 1;
end $function$;
