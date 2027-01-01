-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.mark_chat_read(p_scope text, p_game text, p_thread text, p_upto bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  k text := public.chat_thread_of(p_thread, null);
  newest bigint;
  upto bigint;
  had bigint;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_upto is null or p_upto < 0 then raise exception 'Say which message was read.' using errcode = 'P0001'; end if;
  if not public.chat_thread_exists(p_scope, p_game, k) then
    raise exception 'That chat isn''t here.' using errcode = 'P0001';
  end if;
  select max(m.id) into newest from public.chat_thread_rows(p_scope, p_game, k) m;
  upto := least(p_upto, coalesce(newest, 0));
  select last_read_id into had from public.chat_thread_marks
  where profile_id = me and scope = p_scope and game_id is not distinct from p_game and thread_key is not distinct from k;
  if had is not null and had >= upto then return; end if;
  if not public.count_write('chat_read', me, 2000, interval '1 hour') then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;
  insert into public.chat_thread_marks as x (profile_id, scope, game_id, thread_key, last_read_id)
  values (me, p_scope, p_game, k, upto)
  on conflict on constraint chat_thread_marks_unique do update
    set last_read_id = greatest(x.last_read_id, excluded.last_read_id), updated_at = now();
  update public.chat_mentions set read_at = now()
  where profile_id = me and read_at is null and message_id <= upto
    and scope = p_scope and game_id is not distinct from p_game and thread_key is not distinct from k;
end $function$;
