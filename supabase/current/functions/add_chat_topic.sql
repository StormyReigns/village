-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.add_chat_topic(p_scope text, p_game text, p_key text, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  made uuid;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_scope not in ('game', 'site', 'talk') or (p_scope <> 'game' and p_game is not null)
     or (p_game is not null and not exists (select 1 from public.games where id = p_game)) then
    raise exception 'That place isn''t here.' using errcode = 'P0001';
  end if;
  if not public.is_moderator(p_game) then
    raise exception 'Only moderators add topics for now.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.chat_topics t
             where t.scope = p_scope and t.key = lower(btrim(p_key)) and (t.game_id is null or t.game_id = p_game)) then
    raise exception 'That topic is already here.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_topic', me, 20, interval '1 day') then
    raise exception 'Slow down a little: 20 topics a day at most.' using errcode = 'P0001';
  end if;
  insert into public.chat_topics (scope, game_id, key, name, position, created_by)
  values (p_scope, p_game, lower(btrim(p_key)), btrim(p_name),
          coalesce((select max(position) from public.chat_topics where scope = p_scope and game_id is not distinct from p_game), 0) + 1, me)
  returning id into made;
  return made;
end $function$;
