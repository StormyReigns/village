-- Last changed by 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.score_videos()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int; share_new numeric := public.video_rank_amount('video_rank_new'); share_busy numeric := public.video_rank_amount('video_rank_busy');
  busy_at numeric := public.video_rank_amount('video_rank_at');
begin
  update public.videos v set score = s.points
  from (
    select x.id, public.video_points(y.views, y.likes, y.published_at, coalesce(p.plays, 0), coalesce(t.helped, 0), coalesce(t.not_helped, 0), share_new, share_busy, busy_at) as points
    from public.videos x
    left join public.youtube_videos y on y.youtube_id = x.youtube_id
    left join (select vp.video_id, count(*) as plays from public.video_plays vp where vp.viewer not like 'session:%' group by 1) p on p.video_id = x.id
    left join (select vv.video_id, count(*) filter (where vv.value = 1) as helped, count(*) filter (where vv.value = -1) as not_helped
               from public.video_votes vv group by 1) t on t.video_id = x.id
    where x.status = 'live'
  ) s
  where s.id = v.id and v.score is distinct from s.points;
  get diagnostics n = row_count;
  return n;
end $function$;
