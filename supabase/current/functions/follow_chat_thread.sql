-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.follow_chat_thread(p_scope text, p_game text, p_thread text, p_follow boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  k text := public.chat_thread_of(p_thread, null);
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_follow is null then raise exception 'Say whether to follow it.' using errcode = 'P0001'; end if;
  if not public.chat_thread_exists(p_scope, p_game, k) then
    raise exception 'That chat isn''t here.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_follow', me, 200, interval '1 hour') then
    raise exception 'Slow down a little: 200 follows an hour at most.' using errcode = 'P0001';
  end if;
  insert into public.chat_thread_marks as x (profile_id, scope, game_id, thread_key, follow, last_read_id)
  values (me, p_scope, p_game, k, case when p_follow then 'self' else 'off' end,
          coalesce((select max(m.id) from public.chat_thread_rows(p_scope, p_game, k) m), 0))
  on conflict on constraint chat_thread_marks_unique do update
    set follow = excluded.follow, updated_at = now();
end $function$;
