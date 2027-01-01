-- Last changed by 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.discord_hook_status(g text)
 RETURNS TABLE(last4 text, kinds text[], status text, last_error text, last_sent_at timestamp with time zone, updated_at timestamp with time zone, waiting integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select h.last4, h.kinds, h.status, h.last_error, h.last_sent_at, h.updated_at,
         (select count(*)::int from public.discord_outbox o where o.game_id = h.game_id and o.sent_at is null and o.kind <> 'test')
  from public.discord_hooks h
  where h.game_id = g and auth.uid() is not null and public.is_moderator(g)
$function$;
