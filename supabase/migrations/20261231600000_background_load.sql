-- Less background work for the database (docs/build-log.md, 2026-12-25). Safe to run twice. In the SQL Editor, as usual.
-- Nothing players or moderators see changes.
--
--   1. discord_flush() stops at once when there's nothing to post and no answer from Discord to read, and never runs twice
--      at the same moment.
--   2. "Send a test" posts right away itself, so the slower timer doesn't keep a moderator waiting.
--   3. The Discord timer runs every 2 minutes, not every minute. Posts already wait for 10 quiet minutes.
--   4. A daily job clears the timers' own log (cron.job_run_details) of runs older than 3 days. Nothing cleared it before.
--   5. chat_answers leaves the live tables: no screen listens to it (a best answer is announced on the post's own line).
--
-- To undo 3: select cron.schedule('village-discord-flush', '* * * * *', 'select public.discord_flush()');
-- To undo 4: select cron.unschedule('village-cron-log-cleanup');
-- To undo 5: alter publication supabase_realtime add table public.chat_answers;

-- 1. The sender: as in 20261111000000_discord_posts.sql, with the two checks at the top ---------------------------------
create or replace function public.discord_flush() returns int
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke execute on function public.discord_flush() from public, anon, authenticated;

-- 2. A test goes out as it's asked for -----------------------------------------------------------------------------------
create or replace function public.discord_send_test(g text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_moderator(g) then
    raise exception 'Only this game''s moderators can send a test.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.discord_hooks where game_id = g) then
    raise exception 'Connect a Discord channel first.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.discord_outbox where game_id = g and kind = 'test' and created_at > now() - interval '1 minute') then
    raise exception 'A test is on its way. One a minute at most.' using errcode = 'P0001';
  end if;
  insert into public.discord_outbox (game_id, kind) values (g, 'test');
  -- Sent now. If that fails, the timer sends it.
  begin
    perform public.discord_flush();
  exception when others then
    raise warning 'Discord test for % left to the timer: %', g, sqlerrm;
  end;
end $$;
revoke execute on function public.discord_send_test(text) from public, anon;
grant execute on function public.discord_send_test(text) to authenticated;

-- 3 and 4. The timers (scheduling a name again replaces it) --------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('village-discord-flush', '*/2 * * * *', 'select public.discord_flush()') $c$;
    -- 04:37 UTC, away from the other timers. Runs still going (no end yet) go by when they started.
    execute $c$ select cron.schedule('village-cron-log-cleanup', '37 4 * * *',
      $j$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '3 days'$j$) $c$;
  end if;
end $$;

-- 5. A live table nobody listens to --------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_answers') then
    alter publication supabase_realtime drop table public.chat_answers;
  end if;
end $$;

-- 6. Readout (every column should say true) -----------------------------------------------------------------------------
select
  not has_function_privilege('anon', 'public.discord_flush()', 'execute')
    and not has_function_privilege('authenticated', 'public.discord_flush()', 'execute')                    as only_the_timer_flushes,
  not has_function_privilege('anon', 'public.discord_send_test(text)', 'execute')
    and has_function_privilege('authenticated', 'public.discord_send_test(text)', 'execute')                as signed_in_only_tests,
  position('pg_try_advisory_xact_lock' in pg_get_functiondef('public.discord_flush()'::regprocedure)) > 0   as new_sender_in_place,
  not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_answers') as best_answers_not_live;
