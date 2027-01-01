-- Last changed by 20261212000000_rewards.sql
CREATE OR REPLACE FUNCTION public.market_day_post(g text, mday date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  h     record;
  title text;
  home  text;
  lines text[];
  total int;
  body  jsonb;
  rid   bigint;
begin
  if to_regproc('net.http_post') is null then return 0; end if;
  select k.* into h from public.discord_hooks k where k.game_id = g and k.status = 'ok' and 'spotlight' = any(k.kinds);
  if h.game_id is null then return 0; end if;
  select gm.title into title from public.games gm where gm.id = g;
  home := public.village_url() || '/g/' || g;
  select array_agg(x.line order by x.place), count(*)::int into lines, total
  from (select m.place,
               '• [' || public.discord_safe(coalesce(nullif(p.display_name, ''), p.username), 40) || '](' ||
               public.village_url() || '/u/' || p.username || ') · ' ||
               m.changes || case when m.changes = 1 then ' change' else ' changes' end as line
        from public.market_day_builders m join public.profiles p on p.id = m.profile_id
        where m.game_id = g and m.market_day = mday) x;
  if coalesce(total, 0) = 0 then return 0; end if;
  body := jsonb_build_object(
    'username', 'Village',
    'avatar_url', public.village_url() || '/village/logo.png',
    'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb),
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', left('Market Day thanks · ' || title, 256),
      'url', home || '/credits',
      'description', 'These players built the ' || public.discord_safe(title, 100) || ' app this week:' || E'\n' ||
                     array_to_string(lines[1:10], E'\n') ||
                     case when total > 10 then E'\nand ' || (total - 10) || ' more' else '' end ||
                     E'\n\n[See what''s new](' || home || ')',
      'color', 16762173,
      'footer', jsonb_build_object('text', 'Built by players · Village'))));
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' into rid
    using h.url, body, '{"Content-Type": "application/json"}'::jsonb;
  insert into public.discord_sends (request_id, game_id) values (rid, g) on conflict do nothing;
  return 1;
exception when others then
  raise warning 'Market Day thanks not posted for %: %', g, sqlerrm;
  return 0;
end $function$;
