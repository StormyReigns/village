-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20261108180000_videos.sql
CREATE OR REPLACE FUNCTION public.video_defaults()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare y public.youtube_videos%rowtype;
begin
  if new.card_id is not null then
    new.game_id := (select game_id from public.cards where id = new.card_id);
    if new.game_id is null then
      raise exception 'That entry isn''t in the app.' using errcode = 'P0001';
    end if;
  elsif new.block_key is not null then
    if not exists (select 1 from public.game_blocks where game_id = new.game_id and block_key = new.block_key) then
      raise exception 'That Block isn''t in the app.' using errcode = 'P0001';
    end if;
  elsif not exists (select 1 from public.app_pages where game_id = new.game_id and page_key = new.page_key) then
    raise exception 'That Page isn''t in the app.' using errcode = 'P0001';
  end if;
  new.status := 'live';
  new.removed_by := null;
  new.removed_at := null;
  new.created_at := now();
  if coalesce(current_setting('village.guide_videos', true), '') <> 'on' then new.pinned := null; end if;
  select * into y from public.youtube_videos x where x.youtube_id = new.youtube_id;
  new.score := public.video_points(y.views, y.likes, y.published_at, 0, 0, 0,
    public.video_rank_amount('video_rank_new'), public.video_rank_amount('video_rank_busy'), public.video_rank_amount('video_rank_at'));
  return new;
end $function$;
