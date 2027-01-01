-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.pin_post(p_message bigint, p_on boolean DEFAULT true, p_replace bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me   uuid := auth.uid();
  post public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether to pin it.' using errcode = 'P0001'; end if;
  select * into post from public.chat_messages m where m.id = p_message;
  if post.id is null or post.removed_at is not null or post.kind <> 'chat' or post.topic_id is null then
    raise exception 'That post isn''t here any more.' using errcode = 'P0001';
  end if;
  if not public.can_pin(post.scope, post.game_id) then
    raise exception 'Only moderators and the game''s top builders can pin posts.' using errcode = 'P0001';
  end if;
  if public.is_seed(post.author_id) then
    raise exception 'That''s a made-up post, so it can''t take one of the forum''s pins.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('village-pins:' || post.scope || ':' || coalesce(post.game_id, ''), 0));
  if p_on = exists (select 1 from public.pinned_posts p where p.message_id = post.id and p.unpinned_at is null) then return; end if;
  if not public.count_write('pin', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 pins an hour at most.' using errcode = 'P0001';
  end if;
  if not p_on then
    update public.pinned_posts set unpinned_at = now() where message_id = post.id;
    return;
  end if;
  update public.pinned_posts p set unpinned_at = now()
  where p.message_id = p_replace and p.scope = post.scope and p.game_id is not distinct from post.game_id and p.unpinned_at is null;
  if (select count(*) from public.pinned_posts p where p.scope = post.scope and p.game_id is not distinct from post.game_id
        and p.unpinned_at is null) >= (select r.max_pins from public.forum_pin_rules() r) then
    raise exception 'This forum has all its pins. Pick one to replace.' using errcode = 'P0001';
  end if;
  insert into public.pinned_posts (message_id, pinned_by) values (post.id, me)
  on conflict (message_id) do update set pinned_by = excluded.pinned_by, created_at = now(), unpinned_at = null;
end $function$;
