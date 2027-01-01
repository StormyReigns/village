-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.my_chats(max_rows integer DEFAULT 50)
 RETURNS TABLE(scope text, game_id text, thread_key text, follow text, posted boolean, last_read_id bigint, unread integer, last_id bigint, last_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select k.scope, k.game_id, k.thread_key, k.follow, k.posted, k.last_read_id,
         coalesce(s.unread, 0), s.last_id, s.last_at
  from public.chat_thread_marks k
  left join lateral (
    select count(*) filter (where m.id > k.last_read_id and m.kind = 'chat' and m.author_id <> auth.uid())::int as unread,
           max(m.id) as last_id, max(m.created_at) as last_at
    from public.chat_thread_rows(k.scope, k.game_id, k.thread_key) m
    where m.removed_at is null
  ) s on true
  where k.profile_id = auth.uid()
    and (k.follow in ('self', 'auto') or (k.posted and k.follow is distinct from 'off'))
  order by coalesce(s.last_at, k.updated_at) desc
  limit least(greatest(coalesce(max_rows, 50), 1), 200)
$function$;
