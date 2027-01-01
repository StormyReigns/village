-- Last changed by 20270120000000_video_back.sql
-- Before that: 20261108180000_videos.sql, 20261108200000_video_removal_window.sql
CREATE OR REPLACE FUNCTION public.remove_video(v uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare vid public.videos;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;  -- new
  select * into vid from public.videos where id = v for update;
  if vid.id is null then raise exception 'That video isn''t here.' using errcode = 'P0001'; end if;
  if not (public.is_moderator(vid.game_id)
          or (vid.added_by is not distinct from auth.uid() and vid.created_at > now() - interval '1 hour')) then
    if vid.added_by = auth.uid() then
      raise exception 'You can only delete it in its first hour. Ask for removal instead.' using errcode = 'P0001';
    end if;
    raise exception 'Only a moderator can take it down.' using errcode = 'P0001';
  end if;
  if vid.status = 'removed' then return; end if;  -- new: who removed it stays who removed it
  update public.videos set status = 'removed', removed_by = auth.uid(), removed_at = now() where id = v;
  update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where video_id = v and status = 'open';
end $function$;
