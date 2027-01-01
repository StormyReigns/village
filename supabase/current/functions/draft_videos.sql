-- Last changed by 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.draft_videos()
 RETURNS SETOF text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select w.id from (
    select e.value ->> 'id' as id, max(d.created_at) as at
    from public.drafts d
    cross join lateral jsonb_array_elements(case when jsonb_typeof(d.content -> 'videos') = 'array' then d.content -> 'videos' else '[]' end) with ordinality e
    where d.status in ('checking', 'open', 'approved', 'preview') and d.content ? 'videos' and e.ordinality <= 12
    group by 1
  ) w
  where w.id ~ '^[A-Za-z0-9_-]{11}$' order by w.at desc limit 200
$function$;
