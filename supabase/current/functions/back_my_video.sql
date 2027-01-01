-- Last changed by 20261219200000_video_tidy.sql
CREATE OR REPLACE FUNCTION public.back_my_video(v uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare vid public.videos; others int;
begin
  select * into vid from public.videos where id = v and status = 'live';
  if vid.id is null or auth.uid() is null or vid.added_by is distinct from auth.uid() then
    raise exception 'Only whoever added it can do that.' using errcode = 'P0001';
  end if;
  if vid.created_at < now() - interval '10 minutes' then
    raise exception 'That only works right after adding it.' using errcode = 'P0001';
  end if;
  select count(*) into others from public.videos o
  where o.id <> vid.id and o.status = 'live' and o.game_id = vid.game_id and o.created_at <= vid.created_at
    and o.card_id is not distinct from vid.card_id
    and o.block_key is not distinct from vid.block_key
    and o.page_key is not distinct from vid.page_key;
  if others < 3 then
    raise exception 'That only works where there were already 3 videos.' using errcode = 'P0001';
  end if;
  insert into public.video_votes (video_id, voter_id, value) values (v, auth.uid(), 1)
  on conflict (video_id, voter_id) do nothing;
end $function$;
