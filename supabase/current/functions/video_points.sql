-- Last changed by 20270115000000_video_likes.sql
-- Before that: 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.video_points(views bigint, likes bigint, published timestamp with time zone, plays bigint, helped bigint, not_helped bigint, share_new numeric, share_busy numeric, busy_at numeric)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select round(1000 * ((1 - m.share) * m.youtube + m.share * (1 - (1 - m.played) * (1 - m.liked))))::int
  from (
    select
      (0.5 * least(1, ln(1 + coalesce(views, 0)::float8) / ln(1000001::float8))
        + case when likes is null then 0 else 0.25 * least(1, ln(1 + likes::float8) / ln(50001::float8)) end
        + case when published is null then 0 else 0.25 * power(0.5::float8, greatest(0, extract(epoch from now() - published)::float8) / 31536000) end)
        / case when likes is null then 0.75 else 1 end                                                         as youtube,
      plays::float8 / (plays + 3)                                                                              as played,
      helped::float8 / (helped + 2)                                                                            as liked,
      (share_new + (share_busy - share_new) * least(1, (plays + helped)::float8 / greatest(busy_at, 1))) / 100 as share
  ) m
$function$;
