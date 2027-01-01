-- Last changed by 20270120000000_video_back.sql
CREATE OR REPLACE FUNCTION public.add_video(p_card uuid, p_youtube_id text, p_start integer DEFAULT 0)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); vid public.videos; made uuid; was text; at_second int := least(greatest(coalesce(p_start, 0), 0), 86400);
begin
  if me is null then raise exception 'Sign in to add a video.' using errcode = 'P0001'; end if;
  if p_youtube_id is null or p_youtube_id !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'That isn''t a YouTube video.' using errcode = 'P0001';
  end if;
  -- Held until this is done, so two people bringing it back at once can't both.
  select * into vid from public.videos x where x.card_id = p_card and x.youtube_id = p_youtube_id for update;

  if vid.id is null then
    -- A new one: the table's own triggers fill in its game and hold the limits and mutes, as when it's added straight in.
    insert into public.videos (card_id, youtube_id, start_seconds, added_by) values (p_card, p_youtube_id, at_second, me)
    on conflict (card_id, youtube_id) do nothing returning id into made;
    if made is null then raise exception 'That video is already on this entry.' using errcode = 'P0001'; end if;
    return made;
  end if;

  if vid.status = 'live' then raise exception 'That video is already on this entry.' using errcode = 'P0001'; end if;
  was := public.video_removal(vid);
  if was = 'staff' and not public.is_moderator(vid.game_id) then
    raise exception 'A moderator took this video down here, so it can''t be added back.' using errcode = 'P0001';
  end if;
  perform public.stop_if_muted(vid.game_id);
  perform public.limit_hold('video', me, vid.game_id);
  perform public.limit_hold('video_day', me, vid.game_id);
  -- Bringing the same one back and forth is one row, which the limits above count once.
  if not public.count_write('video_back', me, 20, interval '1 hour') then
    raise exception 'Slow down a little: 20 videos brought back an hour at most.' using errcode = 'P0001';
  end if;

  update public.videos set status = 'live', removed_by = null, removed_at = null, pinned = null, added_by = me, created_at = now(), start_seconds = at_second
  where id = vid.id;
  delete from public.video_votes vv where vv.video_id = vid.id and vv.voter_id = me;
  -- A moderator undoing a takedown is in the log, like the takedown.
  if was = 'staff' then perform public.mod_note('video_restored', vid.game_id, vid.added_by, p_ref => vid.id::text); end if;
  return vid.id;
end $function$;
