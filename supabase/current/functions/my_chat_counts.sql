-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.my_chat_counts()
 RETURNS TABLE(threads integer, mentions integer, total integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with fresh as (
    select m.id from public.chat_thread_marks k
    cross join lateral public.chat_thread_rows(k.scope, k.game_id, k.thread_key) m
    where k.profile_id = auth.uid() and k.follow in ('self', 'auto')
      and m.id > k.last_read_id and m.kind = 'chat' and m.removed_at is null and m.author_id <> auth.uid()
  ), tagged as (
    select x.message_id as id from public.chat_mentions x
    join public.chat_messages m on m.id = x.message_id and m.removed_at is null
    where x.profile_id = auth.uid() and x.read_at is null
  )
  select (select count(*) from fresh)::int, (select count(*) from tagged)::int,
         (select count(*) from (select id from fresh union select id from tagged) u)::int
$function$;
