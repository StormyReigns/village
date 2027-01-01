-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_marks_follow_card()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  was text := 'draft:' || new.id;
  now_key text := 'card:' || new.card_id;
begin
  begin
    -- Where someone already has a mark on the card, fold the Draft's into it.
    update public.chat_thread_marks c
    set last_read_id = greatest(c.last_read_id, d.last_read_id),
        posted = c.posted or d.posted,
        follow = coalesce(c.follow, d.follow),
        updated_at = now()
    from public.chat_thread_marks d
    where d.scope = 'game' and d.game_id = new.game_id and d.thread_key = was
      and c.profile_id = d.profile_id and c.scope = 'game' and c.game_id = new.game_id and c.thread_key = now_key;
    delete from public.chat_thread_marks d
    where d.scope = 'game' and d.game_id = new.game_id and d.thread_key = was
      and exists (select 1 from public.chat_thread_marks c
                  where c.profile_id = d.profile_id and c.scope = 'game' and c.game_id = new.game_id and c.thread_key = now_key);
    update public.chat_thread_marks set thread_key = now_key, updated_at = now()
    where scope = 'game' and game_id = new.game_id and thread_key = was;
    update public.chat_mentions set thread_key = now_key
    where scope = 'game' and game_id = new.game_id and thread_key = was;
  exception when others then
    raise warning 'Chat follows for Draft % not moved to its card: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
