-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.hold_news(mid bigint, t text, b text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.inbox i using public.chat_messages m
  where m.id = mid and i.profile_id = m.author_id and i.type = 'message_held' and i.payload ->> 'message' = mid::text;
  insert into public.inbox (profile_id, game_id, type, payload)
  select m.author_id, m.game_id, 'message_held', jsonb_build_object('message', m.id, 'back', m.removed_at is null, 'title', t, 'body', b)
  from public.chat_messages m where m.id = mid;
$function$;
