-- Last changed by 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.set_discord_hook(g text, link text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m text[];
begin
  if auth.uid() is null or not public.is_moderator(g) then
    raise exception 'Only this game''s moderators can connect Discord.' using errcode = 'P0001';
  end if;
  m := regexp_match(trim(coalesce(link, '')),
    '^https://(?:discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)/api/(?:v[0-9]+/)?webhooks/([0-9]{17,20})/([A-Za-z0-9_-]{60,100})/?$', 'i');
  if m is null then
    raise exception 'That isn''t a Discord webhook link. It should start with https://discord.com/api/webhooks/' using errcode = 'P0001';
  end if;
  insert into public.discord_hooks (game_id, url, last4, set_by)
  values (g, 'https://discord.com/api/webhooks/' || m[1] || '/' || m[2], right(m[2], 4), auth.uid())
  on conflict (game_id) do update
    set url = excluded.url, last4 = excluded.last4, status = 'ok', last_error = null,
        set_by = excluded.set_by, updated_at = now();
  return right(m[2], 4);
end $function$;
