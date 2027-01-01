-- Last changed by 20270110000000_video_ranking.sql
CREATE OR REPLACE FUNCTION public.guide_videos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare list jsonb; was jsonb; by_whom uuid; x jsonb; yt text; kept text[] := '{}';
begin
  if new.channel <> 'stable' then return null; end if;
  select r.content -> 'videos', coalesce(d.author_id, r.created_by) into list, by_whom
  from public.card_revisions r left join public.drafts d on d.id = r.draft_id where r.id = new.revision_id;
  if tg_op = 'UPDATE' then select r.content -> 'videos' into was from public.card_revisions r where r.id = old.revision_id; end if;
  if list is null and was is null then return null; end if;
  begin
    perform set_config('village.guide_videos', 'on', true);
    for x in select e.value from jsonb_array_elements(case when jsonb_typeof(list) = 'array' then list else '[]' end) with ordinality e where e.ordinality <= 12 order by e.ordinality loop
      yt := x ->> 'id';
      if yt is null or yt !~ '^[A-Za-z0-9_-]{11}$' or yt = any(kept) then continue; end if;
      kept := kept || yt;
      insert into public.videos as v (card_id, youtube_id, start_seconds, added_by, pinned)
      values (new.card_id, yt, case when x ->> 'start' ~ '^[0-9]{1,5}$' then least((x ->> 'start')::int, 86400) else 0 end, by_whom, cardinality(kept))
      on conflict (card_id, youtube_id) do update set pinned = excluded.pinned, start_seconds = excluded.start_seconds, status = 'live', removed_at = null
      where v.status = 'live' or v.removed_by is null;
    end loop;
    update public.videos v set status = 'removed', removed_at = now(), pinned = null
    where v.card_id = new.card_id and v.status = 'live' and v.pinned is not null and v.youtube_id <> all(kept);
    perform set_config('village.guide_videos', '', true);
  exception when others then
    raise warning 'Videos of guide % not updated: %', new.card_id, sqlerrm;
  end;
  return null;
end $function$;
