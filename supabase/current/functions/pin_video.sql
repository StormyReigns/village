-- Last changed by 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.pin_video(v uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); vid public.videos;
begin
  select * into vid from public.videos x where x.id = v and x.status = 'live';
  if vid.id is null then raise exception 'That video isn''t here.' using errcode = 'P0001'; end if;
  if me is null or not public.is_moderator(vid.game_id) then
    raise exception 'Only this game''s moderators can pin a video.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cards c join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key where c.id = vid.card_id and b.type = 'guide') then
    raise exception 'A guide''s videos are put in order in its editor.' using errcode = 'P0001';
  end if;
  if not public.count_write('video_pin', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 pins an hour at most.' using errcode = 'P0001';
  end if;
  -- One pin per spot: a new one takes the place of the last.
  update public.videos x set pinned = case when p_on and x.id = v then 1 end
  where x.game_id = vid.game_id and x.card_id is not distinct from vid.card_id and x.block_key is not distinct from vid.block_key
    and x.page_key is not distinct from vid.page_key and (x.id = v or x.pinned is not null);
  perform public.mod_note(case when p_on then 'video_pinned' else 'video_unpinned' end, vid.game_id, vid.added_by, p_ref => v::text);
end $function$;
