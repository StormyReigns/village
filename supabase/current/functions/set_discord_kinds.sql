-- Last changed by 20261212000000_rewards.sql
-- Before that: 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.set_discord_kinds(g text, k text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or not public.is_moderator(g) then
    raise exception 'Only this game''s moderators can change Discord posts.' using errcode = 'P0001';
  end if;
  if not (coalesce(k, '{}') <@ array['published', 'spotlight']) then
    raise exception 'Unknown kind of post.' using errcode = 'P0001';
  end if;
  update public.discord_hooks set kinds = coalesce(k, '{}'), updated_at = now() where game_id = g;
  if not found then raise exception 'Connect a Discord channel first.' using errcode = 'P0001'; end if;
  -- Lines of a kind no longer posted won't go out.
  delete from public.discord_outbox o where o.game_id = g and o.sent_at is null and o.kind <> 'test' and not (o.kind = any(coalesce(k, '{}')));
end $function$;
