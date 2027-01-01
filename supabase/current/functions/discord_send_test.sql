-- Last changed by 20261231600000_background_load.sql
-- Before that: 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.discord_send_test(g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
