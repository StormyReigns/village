-- Videos: adding one back after it was removed (Build 82b, 2026-12-31; docs/blocks/videos.md, "Adding one back").
-- Run after 20270115000000_video_likes.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this: it goes on adding videos straight into the table. Safe to run twice. Nothing is deleted
-- and no row is changed by running it.
-- If 20261108200000_video_removal_window.sql is ever run again, run this one again after it.
--
-- A removed video stays in the table, so a takedown sticks. That also stopped players undoing their own removals.
--   add_video()          adds a video to an entry, or brings back the one that was removed there:
--                          removed by whoever added it, or taken off a guide by its builders: anyone signed in may bring it back
--                          taken down by a moderator: only that game's moderators may
--                        Whoever brings it back is who added it from then on, so it has a new first hour to delete it in, and counts toward
--                        their limits an hour and a day, like any video they add. Its likes, plays and reports stay; their own like goes,
--                        since nobody likes a video they added. Also at most 20 brought back an hour.
--   video_removed_here() whether a video was removed from an entry, and by which kind of person: 'yours', 'player' or 'staff'. Never who.
--   remove_video()       as it was, and: one already removed stays as it is. Before, whoever added it could "delete" a video a moderator
--                        had just taken down, which made it look like their own removal.
--
-- To undo: drop function public.add_video(uuid, text, int), public.video_removed_here(uuid, text), public.video_removal(public.videos);
--          run 20261108200000_video_removal_window.sql again.

begin;

do $$
begin
  if to_regprocedure('public.guide_passersby(uuid)') is null or to_regprocedure('public.limit_hold(text, uuid, text)') is null
     or to_regprocedure('public.stop_if_muted(text)') is null or to_regprocedure('public.count_write(text, uuid, int, interval)') is null
     or to_regclass('public.mod_log') is null then
    raise exception 'Run the earlier migrations first, up to 20270115000000_video_likes.sql.';
  end if;
end $$;

-- 1. Who removed it ------------------------------------------------------------------------------------------------------------
-- Only a moderator or whoever added it can remove one, so anyone but whoever added it was a moderator. With nobody named, a guide's
-- builders took it off their list, or the moderator's account is gone since: then the log still has the takedown, with nobody on it.
create or replace function public.video_removal(vid public.videos) returns text
language sql stable security definer set search_path = public as $$
  select case
    when vid.status is distinct from 'removed' then null
    when vid.removed_by is not null and vid.removed_by is distinct from vid.added_by then 'staff'
    when vid.removed_by is null and exists (select 1 from public.mod_log l
      where l.action = 'video_removed' and l.ref = vid.id::text and l.at = vid.removed_at and l.actor is null) then 'staff'
    when vid.removed_by = auth.uid() then 'yours'
    else 'player' end
$$;

create or replace function public.video_removed_here(p_card uuid, p_youtube_id text) returns text
language plpgsql stable security definer set search_path = public as $$
declare vid public.videos;
begin
  if auth.uid() is null then return null; end if;
  select * into vid from public.videos x where x.card_id = p_card and x.youtube_id = p_youtube_id;
  if vid.id is null then return null; end if;
  return public.video_removal(vid);
end $$;

-- 2. Adding, and adding back ---------------------------------------------------------------------------------------------------
create or replace function public.add_video(p_card uuid, p_youtube_id text, p_start int default 0) returns uuid
language plpgsql security definer set search_path = public as $$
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
end $$;

-- 3. Removing one that's already removed changes nothing -----------------------------------------------------------------------
-- As in 20261108200000_video_removal_window.sql, but for the two checks marked "new".
create or replace function public.remove_video(v uuid) returns void
language plpgsql security definer set search_path = public as $$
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
end $$;

-- 4. Who may call what ---------------------------------------------------------------------------------------------------------
revoke execute on function public.video_removal(public.videos) from public, anon, authenticated;
revoke execute on function public.add_video(uuid, text, int), public.video_removed_here(uuid, text), public.remove_video(uuid) from public, anon;
grant execute on function public.add_video(uuid, text, int), public.video_removed_here(uuid, text), public.remove_video(uuid) to authenticated;

commit;

-- Readout (every column should say true) --------------------------------------------------------------------------------------
select
  has_function_privilege('authenticated', 'public.add_video(uuid, text, int)', 'execute')
    and not has_function_privilege('anon', 'public.add_video(uuid, text, int)', 'execute')                as adding_is_signed_in_only,
  has_function_privilege('authenticated', 'public.video_removed_here(uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.video_removed_here(uuid, text)', 'execute')            as asking_is_signed_in_only,
  has_function_privilege('authenticated', 'public.remove_video(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.remove_video(uuid)', 'execute')                        as removing_is_signed_in_only,
  not has_function_privilege('authenticated', 'public.video_removal(public.videos)', 'execute')           as who_removed_it_stays_inside,
  not has_table_privilege('authenticated', 'public.videos', 'update')
    and not has_table_privilege('authenticated', 'public.videos', 'delete')                               as no_player_changes_a_video_directly,
  has_table_privilege('authenticated', 'public.videos', 'insert')                                         as the_site_as_it_is_still_adds;
