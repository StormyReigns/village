-- Last changed by 20261231600000_background_load.sql
-- Before that: 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.discord_flush()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  h      record;
  r      record;
  title  text;
  home   text;
  lines  text[];
  total  int;
  body   jsonb;
  rid    bigint;
  posted int := 0;
  base   jsonb := jsonb_build_object(
    'username', 'Village',
    'avatar_url', public.village_url() || '/village/logo.png',
    'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb));
begin
  if to_regproc('net.http_post') is null then return 0; end if;

  -- Nothing to post to a working channel, and no answer to read: done, without touching anything else.
  if not exists (select 1 from public.discord_sends s where not s.checked)
     and not exists (select 1 from public.discord_outbox o join public.discord_hooks k on k.game_id = o.game_id
                     where o.sent_at is null and k.status = 'ok') then
    return 0;
  end if;
  -- One at a time, so the timer and a moderator's test never post the same lines twice.
  if not pg_try_advisory_xact_lock(hashtextextended('discord_flush', 0)) then return 0; end if;

  -- 1. What Discord said about earlier posts (pg_net keeps answers for a few hours).
  for r in execute $q$
    select s.request_id, s.game_id, s.created_at, x.status_code, x.error_msg, x.timed_out
    from public.discord_sends s join net._http_response x on x.id = s.request_id
    where not s.checked order by s.request_id $q$
  loop
    -- An answer about a link that's since been replaced says nothing about the new one.
    update public.discord_hooks k set
      status       = case when r.status_code in (401, 403, 404) then 'broken' else k.status end,
      last_error   = case when r.status_code between 200 and 299 then (case when k.status = 'broken' then k.last_error end)
                          when r.status_code in (401, 403, 404) then 'Discord no longer accepts this link. Paste a new one.'
                          when r.status_code is not null then 'Discord answered ' || r.status_code || '. The next post will try again.'
                          else 'Discord didn''t answer. The next post will try again.' end,
      last_sent_at = case when r.status_code between 200 and 299 then r.created_at else k.last_sent_at end
    where k.game_id = r.game_id and k.updated_at <= r.created_at;
    update public.discord_sends set checked = true where request_id = r.request_id;
  end loop;
  delete from public.discord_sends where created_at < now() - interval '1 day';
  delete from public.discord_outbox where sent_at < now() - interval '30 days';

  -- 2. Each connected game whose lines are ready: a test right away, the rest once it's quiet.
  for h in
    select k.* from public.discord_hooks k
    where k.status = 'ok' and exists (
      select 1 from public.discord_outbox o where o.game_id = k.game_id and o.sent_at is null
      group by o.game_id
      having bool_or(o.kind = 'test')
          or max(o.created_at) < now() - interval '10 minutes'
          or min(o.created_at) < now() - interval '1 hour')
  loop
    select g.title into title from public.games g where g.id = h.game_id;
    home := public.village_url() || '/g/' || h.game_id;

    if exists (select 1 from public.discord_outbox where game_id = h.game_id and sent_at is null and kind = 'test') then
      body := base || jsonb_build_object('embeds', jsonb_build_array(jsonb_build_object(
        'title', 'Village is connected',
        'url', home,
        'description', 'Updates from the ' || public.discord_safe(title, 100) || ' app will show up here.',
        'color', 16762173,
        'footer', jsonb_build_object('text', 'Built by players · Village'))));
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' into rid
        using h.url, body, '{"Content-Type": "application/json"}'::jsonb;
      insert into public.discord_sends (request_id, game_id) values (rid, h.game_id) on conflict do nothing;
      update public.discord_outbox set sent_at = now() where game_id = h.game_id and sent_at is null and kind = 'test';
      posted := posted + 1;
    end if;

    -- Tests go straight out; the rest wait until the game's queue is quiet.
    continue when not exists (
      select 1 from public.discord_outbox o where o.game_id = h.game_id and o.sent_at is null and o.kind = 'published'
      group by o.game_id
      having max(o.created_at) < now() - interval '10 minutes' or min(o.created_at) < now() - interval '1 hour');

    select array_agg(line order by id), count(*)::int into lines, total
    from (select id, line from public.discord_outbox
          where game_id = h.game_id and sent_at is null and kind = 'published' and kind = any(h.kinds)
          order by id) x;
    -- Only the first 10 are listed; the rest are counted.
    if total > 0 then
      body := base || jsonb_build_object('embeds', jsonb_build_array(jsonb_build_object(
        'title', left('New in the ' || title || ' app', 256),
        'url', home,
        'description', array_to_string(lines[1:10], E'\n') ||
                       case when total > 10 then E'\n[and ' || (total - 10) || ' more](' || home || ')' else '' end,
        'color', 16762173,
        'footer', jsonb_build_object('text', 'Built by players · Village'))));
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' into rid
        using h.url, body, '{"Content-Type": "application/json"}'::jsonb;
      insert into public.discord_sends (request_id, game_id) values (rid, h.game_id) on conflict do nothing;
      posted := posted + 1;
    end if;
    update public.discord_outbox set sent_at = now() where game_id = h.game_id and sent_at is null and kind = 'published';
  end loop;
  return posted;
end $function$;
