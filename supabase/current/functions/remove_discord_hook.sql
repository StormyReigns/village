-- Last changed by 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.remove_discord_hook(g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or not public.is_moderator(g) then
    raise exception 'Only this game''s moderators can disconnect Discord.' using errcode = 'P0001';
  end if;
  delete from public.discord_hooks where game_id = g;
  delete from public.discord_outbox where game_id = g and sent_at is null;
end $function$;
