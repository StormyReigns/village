-- Last changed by 20261226000000_seed_content.sql
CREATE OR REPLACE FUNCTION public.seed_remove()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  before jsonb := public.seed_counts();
  gone   bigint[];
  hidden int;
begin
  perform pg_advisory_xact_lock(hashtextextended('village-seed', 0));
  select coalesce(array_agg(m.id), '{}') into gone from public.chat_messages m
  where public.is_seed(m.author_id) or (m.event ->> 'seed') = 'true';

  -- A real person's reply inside a made-up post would be left with no post around it: taken back, never deleted.
  update public.chat_messages m set removed_at = now(), removed_by = m.author_id
  where m.thread_key in (select 'post:' || g from unnest(gone) g) and not (m.id = any(gone)) and m.removed_at is null;
  get diagnostics hidden = row_count;

  -- Real people's follows and read marks: those on made-up posts, and those made for them by seed_add.
  delete from public.chat_thread_marks k
  where k.thread_key in (select 'post:' || g from unnest(gone) g)
     or concat_ws('|', k.profile_id, k.scope, coalesce(k.game_id, ''), k.thread_key) in (select ref from public.seed_rows where kind = 'mark');
  -- A read mark standing on a made-up message in a real chat steps back to the real message before it.
  update public.chat_thread_marks k
  set last_read_id = coalesce((select max(m.id) from public.chat_messages m where m.id < k.last_read_id and not (m.id = any(gone))), 0)
  where k.last_read_id = any(gone) and not public.is_seed(k.profile_id);

  delete from public.forum_lines l
  where public.is_seed(l.author_id) or l.id::text in (select ref from public.seed_rows where kind = 'line');
  delete from public.inbox i where i.payload ->> 'message' in (select g::text from unnest(gone) g);  -- news of those messages
  delete from public.chat_messages where id = any(gone);     -- their reactions, mentions, edits and reports go with them
  delete from auth.users where public.is_seed(id);           -- their profiles, follows and reactions go with them
  delete from public.seed_rows where kind in ('line', 'mark');
  return jsonb_build_object('before', before, 'after', public.seed_counts(), 'real_replies_taken_back', hidden);
end $function$;
