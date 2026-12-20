-- Videos stay tidy when lots get added (docs/blocks/videos.md, "Many videos on one spot", 2026-12-19).
-- Safe to run twice. Run after 20261108180000_videos.sql and 20261108200000_video_removal_window.sql.
--
--   video_plays          one play per viewer per video per day, only for ranking (never shown)
--   count_video_play()   counts a play when someone taps a thumbnail
--   video_tallies()      now also gives each video's plays (votes, then plays, then newest)
--   back_my_video()      "Yes, mine's better": the adder's own upvote, only right after adding it
--                        to a spot that already had 3 or more videos
--   videos_slow_down()   adds the cap: accounts under 7 days old add 3 videos a day (moderators aside)

-- Plays ----------------------------------------------------------------------------------------
-- The viewer is a profile id, or 'session:<random>' for a signed-out browser (one per browser
-- session, made by the app). Days are UTC days.
create table if not exists public.video_plays (
  video_id uuid not null references public.videos (id) on delete cascade,
  viewer   text not null check (viewer ~ '^([0-9a-f-]{36}|session:[A-Za-z0-9-]{8,64})$'),
  day      date not null default ((now() at time zone 'utc')::date),
  primary key (video_id, viewer, day)
);
alter table public.video_plays enable row level security;
-- No policies: only count_video_play() writes, and only video_tallies() reads the totals.
revoke all on public.video_plays from anon, authenticated;

create or replace function public.count_video_play(v uuid, session text default null) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if auth.uid() is not null then who := auth.uid()::text;
  elsif session ~ '^[A-Za-z0-9-]{8,64}$' then who := 'session:' || session;
  else return;
  end if;
  insert into public.video_plays (video_id, viewer)
  select id, who from public.videos where id = v and status = 'live'
  on conflict do nothing;
end $$;
grant execute on function public.count_video_play(uuid, text) to anon, authenticated;

-- Totals, now with plays. The return type changes, so it's dropped and made again.
drop function if exists public.video_tallies(uuid[]);
create function public.video_tallies(ids uuid[])
returns table (video_id uuid, helped int, not_helped int, plays int)
language sql stable security definer set search_path = public as $$
  select v.id,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = 1)::int,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = -1)::int,
         (select count(*) from public.video_plays p where p.video_id = v.id)::int
  from public.videos v
  where v.id = any(ids[1:500]) and v.status = 'live'
$$;
grant execute on function public.video_tallies(uuid[]) to anon, authenticated;

-- "Yes, mine's better" ---------------------------------------------------------------------------
-- Nobody votes on a video they added (the vote policies). The one exception: right after adding a
-- video to a spot that already had 3 or more, whoever added it may say it beats the top one, which
-- counts as their upvote. Only in the first 10 minutes, and only once.
create or replace function public.back_my_video(v uuid) returns void
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke execute on function public.back_my_video(uuid) from anon;
grant execute on function public.back_my_video(uuid) to authenticated;

-- Rate limits: 10 an hour for everyone, and 3 a day for new accounts -------------------------------
-- A new account is under 7 days old. Moderators of the game have no cap. The day is the last 24
-- hours; removed videos count, so adding and deleting doesn't get around it. The error's hint is
-- "again:<UTC time>", when they can add again, which the app shows in the player's own time.
create or replace function public.videos_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; joined timestamptz; third timestamptz;
begin
  select count(*) into recent from public.videos
  where added_by = new.added_by and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'Slow down a little: 10 videos an hour at most.' using errcode = 'P0001';
  end if;

  select created_at into joined from public.profiles where id = new.added_by;
  if joined > now() - interval '7 days' and not public.is_moderator(new.game_id) then
    -- The third most recent in the last day: once it's a day old, there's room for one more.
    select created_at into third from public.videos
    where added_by = new.added_by and created_at > now() - interval '1 day'
    order by created_at desc offset 2 limit 1;
    if third is not null then
      raise exception 'New accounts can add 3 videos a day.' using errcode = 'P0001',
        hint = 'again:' || to_char(least(third + interval '1 day', joined + interval '7 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists videos_slow_down on public.videos;
create trigger videos_slow_down before insert on public.videos
  for each row execute function public.videos_slow_down();

-- Counting a person's videos in the last day, quickly.
create index if not exists videos_added_by_idx on public.videos (added_by, created_at desc);
